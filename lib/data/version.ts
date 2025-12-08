import { createServerClient } from "@/lib/supabase/client";
import fs from "fs/promises";
import path from "path";

interface DataMetadata {
  lastUpdated: string;
  dataVersion: string;
  aca: {
    states: string[];
    years: number[];
    hasCrosswalk: boolean;
    crosswalkYears: number[];
  };
  ma: {
    states: string[];
    years: number[];
    hasCrosswalk: boolean;
    crosswalkYears: number[];
  };
}

/**
 * Load metadata.json from public/data directory
 */
export async function loadMetadata(): Promise<DataMetadata> {
  const metadataPath = path.join(process.cwd(), "public/data/metadata.json");
  const content = await fs.readFile(metadataPath, "utf-8");
  return JSON.parse(content) as DataMetadata;
}

/**
 * Get the current CMS data version (lastUpdated from metadata.json)
 * This is used to track which version of CMS data each client was analyzed with
 */
export async function getCurrentDataVersion(): Promise<string> {
  const metadata = await loadMetadata();
  return metadata.lastUpdated;
}

/**
 * Update metadata.json with new timestamp
 * Called by conversion scripts after successful data update
 */
export async function updateMetadataTimestamp(): Promise<void> {
  const metadataPath = path.join(process.cwd(), "public/data/metadata.json");
  const metadata = await loadMetadata();
  metadata.lastUpdated = new Date().toISOString();
  await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2));
}

/**
 * Get count of clients that need re-analysis (stale clients)
 * A client is stale if:
 * - analyzed_with_data_version is NULL (never analyzed), or
 * - analyzed_with_data_version doesn't match current data version
 */
export async function getStaleClientCount(): Promise<number> {
  const supabase = createServerClient();
  const currentVersion = await getCurrentDataVersion();

  // Count clients where version is null or doesn't match current
  const { count, error } = await supabase
    .from("rr_clients")
    .select("*", { count: "exact", head: true })
    .or(
      `analyzed_with_data_version.is.null,analyzed_with_data_version.neq.${currentVersion}`
    );

  if (error) {
    console.error("Error counting stale clients:", error);
    throw error;
  }

  return count || 0;
}

/**
 * Get data freshness status for dashboard display
 */
export async function getDataFreshnessStatus(): Promise<{
  currentVersion: string;
  lastUpdated: Date;
  staleClientCount: number;
  totalClientCount: number;
}> {
  const supabase = createServerClient();
  const currentVersion = await getCurrentDataVersion();

  // Get total and stale counts in parallel
  const [staleResult, totalResult] = await Promise.all([
    supabase
      .from("rr_clients")
      .select("*", { count: "exact", head: true })
      .or(
        `analyzed_with_data_version.is.null,analyzed_with_data_version.neq.${currentVersion}`
      ),
    supabase.from("rr_clients").select("*", { count: "exact", head: true }),
  ]);

  if (staleResult.error) throw staleResult.error;
  if (totalResult.error) throw totalResult.error;

  return {
    currentVersion,
    lastUpdated: new Date(currentVersion),
    staleClientCount: staleResult.count || 0,
    totalClientCount: totalResult.count || 0,
  };
}

/**
 * Get list of stale client IDs for targeted re-analysis
 */
export async function getStaleClientIds(): Promise<string[]> {
  const supabase = createServerClient();
  const currentVersion = await getCurrentDataVersion();

  const { data, error } = await supabase
    .from("rr_clients")
    .select("id")
    .or(
      `analyzed_with_data_version.is.null,analyzed_with_data_version.neq.${currentVersion}`
    );

  if (error) {
    console.error("Error fetching stale client IDs:", error);
    throw error;
  }

  return data?.map((c) => c.id) || [];
}
