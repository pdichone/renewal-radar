/**
 * Delete duplicate clients from the database
 * Keeps the first (oldest) record for each unique name+carrier+plan_name combination
 *
 * Usage: npx tsx scripts/delete-duplicate-clients.ts
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Missing Supabase environment variables");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function main() {
  console.log("Fetching all clients...");

  // Get all clients ordered by created_at (oldest first)
  const { data: clients, error } = await supabase
    .from("rr_clients")
    .select("id, name, email, carrier, plan_name, created_at")
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Error fetching clients:", error);
    process.exit(1);
  }

  console.log(`Found ${clients.length} total clients`);

  // Group by name + carrier + plan_name to find duplicates
  const seen = new Map<string, string>(); // key -> first ID
  const duplicateIds: string[] = [];

  for (const client of clients) {
    // Create a unique key based on name, carrier, and plan_name
    const key = `${client.name?.toLowerCase().trim()}|${client.carrier?.toLowerCase().trim()}|${client.plan_name?.toLowerCase().trim()}`;

    if (seen.has(key)) {
      // This is a duplicate - mark for deletion
      duplicateIds.push(client.id);
    } else {
      // First occurrence - keep it
      seen.set(key, client.id);
    }
  }

  console.log(`Found ${duplicateIds.length} duplicate clients to delete`);
  console.log(`Keeping ${seen.size} unique clients`);

  if (duplicateIds.length === 0) {
    console.log("No duplicates found!");
    return;
  }

  // Show some examples of duplicates
  console.log("\nExample duplicates being removed:");
  const examples = clients
    .filter(c => duplicateIds.slice(0, 5).includes(c.id))
    .slice(0, 5);
  for (const ex of examples) {
    console.log(`  - ${ex.name} (${ex.carrier}, ${ex.plan_name})`);
  }

  // First, delete danger flags for these clients
  console.log("\nDeleting danger flags for duplicate clients...");
  const { error: flagsError, count: flagsDeleted } = await supabase
    .from("rr_danger_flags")
    .delete({ count: "exact" })
    .in("client_id", duplicateIds);

  if (flagsError) {
    console.error("Error deleting danger flags:", flagsError);
  } else {
    console.log(`Deleted ${flagsDeleted} danger flags`);
  }

  // Now delete the duplicate clients in batches
  console.log("\nDeleting duplicate clients...");
  const BATCH_SIZE = 100;
  let totalDeleted = 0;

  for (let i = 0; i < duplicateIds.length; i += BATCH_SIZE) {
    const batch = duplicateIds.slice(i, i + BATCH_SIZE);
    const { error: deleteError, count } = await supabase
      .from("rr_clients")
      .delete({ count: "exact" })
      .in("id", batch);

    if (deleteError) {
      console.error(`Error deleting batch ${i / BATCH_SIZE + 1}:`, deleteError);
    } else {
      totalDeleted += count || 0;
      console.log(`  Deleted batch ${Math.floor(i / BATCH_SIZE) + 1}: ${count} clients`);
    }
  }

  console.log(`\nDone! Deleted ${totalDeleted} duplicate clients.`);
  console.log(`Remaining unique clients: ${seen.size}`);
}

main().catch(console.error);
