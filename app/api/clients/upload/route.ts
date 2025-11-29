import { NextRequest, NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";
import { parseCSV, getCountyFips } from "@/lib/csv/parser";
import { v4 as uuidv4 } from "uuid";
import { analyzeAllClients } from "@/lib/analysis/danger-detector";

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

    // Insert valid clients
    let successCount = 0;
    const insertErrors: { row: number; message: string }[] = [];

    for (let i = 0; i < parseResult.data.length; i++) {
      const row = parseResult.data[i];
      try {
        // Get county FIPS code
        const countyFips = getCountyFips(row.state, row.county);

        // Parse premium to number
        const premiumValue = row.premium ? parseFloat(row.premium) : null;

        // Build insert object - base fields first
        const insertData: Record<string, unknown> = {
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
          import_batch_id: batchId,
          imported_at: new Date().toISOString(),
        };

        // Store dob and plan_category if present
        if (row.dob) insertData.dob = row.dob;
        if (row.plan_type) insertData.plan_category = row.plan_type;

        const { error: insertError } = await supabase
          .from(TABLES.CLIENTS)
          .insert(insertData);

        if (insertError) throw insertError;
        successCount++;
      } catch (error) {
        insertErrors.push({
          row: i + 2,
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    // Update batch status
    const { error: updateError } = await supabase
      .from(TABLES.IMPORT_BATCHES)
      .update({
        successful_rows: successCount,
        failed_rows: parseResult.errors.length + insertErrors.length,
        status: "completed",
        completed_at: new Date().toISOString(),
        error_log: JSON.stringify([...parseResult.errors, ...insertErrors]),
      })
      .eq("id", batchId);

    if (updateError) throw updateError;

    // Trigger danger analysis for all clients (includes AI when API key is set)
    let analysisResult = { analyzed: 0, flagsCreated: 0 };
    try {
      analysisResult = await analyzeAllClients();
    } catch (analysisError) {
      console.error("Danger analysis error:", analysisError);
      // Don't fail the upload if analysis fails
    }

    return NextResponse.json({
      success: true,
      batchId,
      totalRows: parseResult.totalRows,
      successfulRows: successCount,
      failedRows: parseResult.errors.length + insertErrors.length,
      errors: [...parseResult.errors, ...insertErrors],
      analysis: {
        clientsAnalyzed: analysisResult.analyzed,
        dangerFlagsCreated: analysisResult.flagsCreated,
      },
    });
  } catch (error) {
    console.error("Error uploading CSV:", error);
    return NextResponse.json(
      { error: "Failed to process CSV file" },
      { status: 500 }
    );
  }
}
