/**
 * Migration script to add dob and plan_category columns to rr_clients table
 * Run with: npx tsx scripts/migrate-add-client-fields.ts
 */

import { createClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Missing Supabase environment variables");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function runMigration() {
  console.log("Running migration to add dob and plan_category columns...\n");

  const sql = `
    -- Add dob column (date of birth)
    ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS dob DATE;

    -- Add plan_category column (ACA or Medicare)
    ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS plan_category VARCHAR(20);

    -- Create index for plan_category filtering
    CREATE INDEX IF NOT EXISTS idx_clients_plan_category ON rr_clients(plan_category);
  `;

  const { error } = await supabase.rpc("exec_sql", { sql_query: sql });

  if (error) {
    // Try running statements individually if RPC fails
    console.log("RPC not available, trying direct SQL execution...\n");

    const statements = [
      "ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS dob DATE",
      "ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS plan_category VARCHAR(20)",
    ];

    for (const stmt of statements) {
      try {
        // Use raw fetch to execute SQL
        const response = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
          method: "POST",
          headers: {
            apikey: supabaseServiceKey as string,
            Authorization: `Bearer ${supabaseServiceKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ sql_query: stmt }),
        });

        if (!response.ok) {
          console.log(`Note: ${stmt.substring(0, 50)}... - may already exist`);
        }
      } catch (e) {
        console.log(`Skipping: ${stmt.substring(0, 50)}...`);
      }
    }

    console.log("\nMigration notes:");
    console.log("The columns may need to be added manually in Supabase SQL Editor.");
    console.log("\nRun this SQL in your Supabase SQL Editor:\n");
    console.log(`
ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS dob DATE;
ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS plan_category VARCHAR(20);
CREATE INDEX IF NOT EXISTS idx_clients_plan_category ON rr_clients(plan_category);
    `);
    return;
  }

  console.log("Migration completed successfully!");
}

runMigration().catch(console.error);
