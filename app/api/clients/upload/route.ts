import { NextRequest, NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";
import { parseCSV, getCountyFips } from "@/lib/csv/parser";
import { v4 as uuidv4 } from "uuid";
import { analyzeNewClients } from "@/lib/analysis/danger-detector";

// Fields to compare for changes (excluding metadata fields)
const COMPARABLE_FIELDS = [
  "email",
  "phone",
  "state",
  "county_fips",
  "county_name",
  "zip_code",
  "carrier",
  "plan_name",
  "current_premium",
  "dob",
  "plan_category",
] as const;

// Check if a client record has changes compared to existing data
function hasChanges(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>
): boolean {
  for (const field of COMPARABLE_FIELDS) {
    const existingVal = existing[field];
    const incomingVal = incoming[field];

    // Normalize null/undefined for comparison
    const normalizedExisting = existingVal ?? null;
    const normalizedIncoming = incomingVal ?? null;

    // Compare values (handle number vs string for premium)
    if (field === "current_premium") {
      const existingNum = normalizedExisting !== null ? Number(normalizedExisting) : null;
      const incomingNum = normalizedIncoming !== null ? Number(normalizedIncoming) : null;
      if (existingNum !== incomingNum) return true;
    } else {
      if (String(normalizedExisting).toLowerCase() !== String(normalizedIncoming).toLowerCase()) {
        // Skip if both are effectively empty
        if (!normalizedExisting && !normalizedIncoming) continue;
        return true;
      }
    }
  }
  return false;
}

// Create a unique key for client matching
function getClientKey(name: string, carrier: string, planName: string): string {
  return `${name?.toLowerCase().trim()}|${carrier?.toLowerCase().trim()}|${planName?.toLowerCase().trim()}`;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    const supabase = getDb();

    // Read file content
    const fileContent = await file.text();

    // Parse CSV
    const parseResult = await parseCSV(fileContent);

    if (parseResult.data.length === 0) {
      return NextResponse.json(
        { error: "No valid rows found in CSV" },
        { status: 400 }
      );
    }

    // Create import batch record
    const batchId = uuidv4();
    const { error: batchError } = await supabase
      .from(TABLES.IMPORT_BATCHES)
      .insert({
        id: batchId,
        file_name: file.name,
        total_rows: parseResult.totalRows,
        successful_rows: 0,
        failed_rows: parseResult.errors.length,
        status: "processing",
      });

    if (batchError) throw batchError;

    // Fetch ALL existing clients to check for duplicates
    const { data: existingClients, error: fetchError } = await supabase
      .from(TABLES.CLIENTS)
      .select("*");

    if (fetchError) throw fetchError;

    // Build lookup map of existing clients by key
    const existingMap = new Map<string, Record<string, unknown>>();
    for (const client of existingClients || []) {
      const key = getClientKey(client.name, client.carrier, client.plan_name);
      existingMap.set(key, client);
    }

    // Categorize incoming rows
    const clientsToInsert: Record<string, unknown>[] = [];
    const clientsToUpdate: { id: string; data: Record<string, unknown> }[] = [];
    const skippedClients: string[] = []; // Already exists, no changes
    const insertErrors: { row: number; message: string }[] = [];

    for (let i = 0; i < parseResult.data.length; i++) {
      const row = parseResult.data[i];
      try {
        // Get county FIPS code
        const countyFips = getCountyFips(row.state, row.county);

        // Parse premium to number
        const premiumValue = row.premium ? parseFloat(row.premium) : null;

        // Build the client data object
        const clientData: Record<string, unknown> = {
          name: row.name,
          email: row.email || null,
          phone: row.phone || null,
          state: row.state,
          county_fips: countyFips || row.county,
          county_name: row.county,
          zip_code: row.zip_code || null,
          carrier: row.carrier,
          plan_name: row.plan_name,
          current_premium: premiumValue,
        };

        // Add optional fields
        if (row.dob) clientData.dob = row.dob;
        if (row.plan_type) clientData.plan_category = row.plan_type;

        // Check if client already exists
        const key = getClientKey(row.name, row.carrier, row.plan_name);
        const existing = existingMap.get(key);

        if (existing) {
          // Client exists - check if there are changes
          if (hasChanges(existing, clientData)) {
            // Has changes - add to update list
            clientsToUpdate.push({
              id: existing.id as string,
              data: {
                ...clientData,
                updated_at: new Date().toISOString(),
                // Clear analysis version so client gets re-analyzed
                analyzed_with_data_version: null,
              },
            });
          } else {
            // No changes - skip
            skippedClients.push(row.name);
          }
        } else {
          // New client - add to insert list
          clientsToInsert.push({
            id: uuidv4(),
            ...clientData,
            import_batch_id: batchId,
            imported_at: new Date().toISOString(),
          });
        }
      } catch (error) {
        insertErrors.push({
          row: i + 2,
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    // Batch insert new clients
    let insertCount = 0;
    const insertedClientIds: string[] = [];

    if (clientsToInsert.length > 0) {
      const BATCH_SIZE = 100;
      for (let i = 0; i < clientsToInsert.length; i += BATCH_SIZE) {
        const batch = clientsToInsert.slice(i, i + BATCH_SIZE);
        const { error: insertError, data: insertedData } = await supabase
          .from(TABLES.CLIENTS)
          .insert(batch)
          .select("id");

        if (insertError) {
          console.error("Batch insert error:", insertError);
          batch.forEach((_, idx) => {
            insertErrors.push({
              row: i + idx + 2,
              message: insertError.message,
            });
          });
        } else if (insertedData) {
          insertCount += insertedData.length;
          insertedClientIds.push(...insertedData.map((c) => c.id));
        }
      }
    }

    // Batch update existing clients with changes
    let updateCount = 0;
    const updatedClientIds: string[] = [];

    if (clientsToUpdate.length > 0) {
      // Update one at a time (Supabase doesn't support batch updates with different values)
      for (const { id, data } of clientsToUpdate) {
        const { error: updateError } = await supabase
          .from(TABLES.CLIENTS)
          .update(data)
          .eq("id", id);

        if (updateError) {
          console.error("Update error for client", id, ":", updateError);
        } else {
          updateCount++;
          updatedClientIds.push(id);
        }
      }
    }

    // Update batch status
    await supabase
      .from(TABLES.IMPORT_BATCHES)
      .update({
        successful_rows: insertCount + updateCount,
        failed_rows: parseResult.errors.length + insertErrors.length,
        status: "completed",
        completed_at: new Date().toISOString(),
        error_log: JSON.stringify([...parseResult.errors, ...insertErrors]),
      })
      .eq("id", batchId);

    // Analyze new and updated clients
    const clientsToAnalyze = [...insertedClientIds, ...updatedClientIds];
    let analysisResult = { analyzed: 0, flagsCreated: 0 };

    if (clientsToAnalyze.length > 0) {
      try {
        // Delete existing danger flags for updated clients (they'll be re-analyzed)
        if (updatedClientIds.length > 0) {
          await supabase
            .from(TABLES.DANGER_FLAGS)
            .delete()
            .in("client_id", updatedClientIds);
        }

        // Analyze all new and updated clients
        analysisResult = await analyzeNewClients(clientsToAnalyze);
      } catch (analysisError) {
        console.error("Danger analysis error:", analysisError);
      }
    }

    return NextResponse.json({
      success: true,
      batchId,
      totalRows: parseResult.totalRows,
      inserted: insertCount,
      updated: updateCount,
      skipped: skippedClients.length,
      failedRows: parseResult.errors.length + insertErrors.length,
      errors: [...parseResult.errors, ...insertErrors].slice(0, 10),
      analysis: {
        clientsAnalyzed: analysisResult.analyzed,
        dangerFlagsCreated: analysisResult.flagsCreated,
      },
      message: `Imported ${insertCount} new clients, updated ${updateCount} existing clients, skipped ${skippedClients.length} unchanged clients.`,
    });
  } catch (error) {
    console.error("Error uploading CSV:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to process CSV file" },
      { status: 500 }
    );
  }
}
