#!/usr/bin/env npx ts-node
/**
 * Medicare Advantage Landscape to JSON Converter
 *
 * Converts CMS Medicare Advantage Landscape CSV to static JSON for RenewalRadar
 *
 * Usage:
 * npx ts-node scripts/convert-ma-landscape.ts \
 *   --input ~/Downloads/CY2026_Landscape_202511/CY2026_Landscape_202511.csv \
 *   --year 2026 --states WA,ID,OR --output ./public/data/ma/2026
 */

import { parse } from "csv-parse/sync";
import { promises as fs } from "fs";
import path from "path";
import { updateMetadataTimestamp, addMAState } from "./utils/update-metadata";

// Output plan type
interface MAPlan {
  id: string;
  contractId: string;
  planId: string;
  segmentId: string;
  contractPlanSegmentId: string;
  planName: string;
  organizationMarketingName: string;
  parentOrganizationName: string;
  contractName: string;
  planType: string;
  contractCategoryType: string;
  partCPremium: number | null;
  partDBasicPremium: number | null;
  partDSupplementalPremium: number | null;
  partDTotalPremium: number | null;
  monthlyConsolidatedPremium: number | null;
  partDDeductible: number | null;
  overallStarRating: number | null;
  partCStarRating: number | null;
  partDStarRating: number | null;
  state: string;
  countyName: string;
  isSanctioned: boolean;
  isSNP: boolean;
  snpType: string;
  inNetworkMOOP: number | null;
  status: "active" | "discontinued" | "sanctioned";
  planYear: number;
}

// CSV Row type
type CSVRow = Record<string, string>;

/**
 * Parse premium value from CSV
 * Handles: "$123.45", "($45.00)", "Not Applicable", ""
 */
function parsePremiumValue(value: string | undefined): number | null {
  if (!value || value === "Not Applicable" || value.trim() === "") {
    return null;
  }

  // Remove $ and commas, handle parentheses for negative
  let cleaned = value.replace(/[$,\s]/g, "");

  // Handle parentheses as negative
  if (cleaned.startsWith("(") && cleaned.endsWith(")")) {
    cleaned = "-" + cleaned.slice(1, -1);
  }

  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

/**
 * Parse star rating value
 */
function parseStarRating(value: string | undefined): number | null {
  if (!value || value === "Not Applicable" || value === "N/A" || value === "") {
    return null;
  }
  const num = parseFloat(value);
  return isNaN(num) ? null : num;
}

/**
 * Parse the landscape CSV
 */
function parseLandscapeCSV(
  csvContent: string,
  targetStates: string[],
  year: number
): MAPlan[] {
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as CSVRow[];

  const plans: MAPlan[] = [];
  const stateSet = new Set(targetStates.map((s) => s.toUpperCase()));

  for (const row of records) {
    const state = row["State Territory Abbreviation"] || row["State"] || "";

    // Filter by target states
    if (!stateSet.has(state.toUpperCase())) continue;

    const contractId = row["Contract ID"] || "";
    const planId = row["Plan ID"] || "";
    const segmentId = row["Segment ID"] || "";
    const isSanctioned = row["Sanctioned Plan"]?.toLowerCase() === "yes";

    // Create unique ID
    const id = `${contractId}_${planId}${segmentId ? "_" + segmentId : ""}`;

    const plan: MAPlan = {
      id,
      contractId,
      planId,
      segmentId,
      contractPlanSegmentId: row["Contract Plan Segment ID"] || id,
      planName: row["Plan Name"] || "",
      organizationMarketingName: row["Organization Marketing Name"] || "",
      parentOrganizationName: row["Parent Organization Name"] || "",
      contractName: row["Contract Name"] || "",
      planType: row["Plan Type"] || "",
      contractCategoryType: row["Contract Category Type"] || "",
      partCPremium: parsePremiumValue(row["Part C Premium"]),
      partDBasicPremium: parsePremiumValue(row["Part D Basic Premium"]),
      partDSupplementalPremium: parsePremiumValue(
        row["Part D Supplemental Premium"]
      ),
      partDTotalPremium: parsePremiumValue(row["Part D Total Premium"]),
      monthlyConsolidatedPremium: parsePremiumValue(
        row["Monthly Consolidated Premium (Part C + D)"]
      ),
      partDDeductible: parsePremiumValue(row["Annual Part D Deductible Amount"]),
      overallStarRating: parseStarRating(row["Overall Star Rating"]),
      partCStarRating: parseStarRating(row["Part C Summary Star Rating"]),
      partDStarRating: parseStarRating(row["Part D Summary Star Rating"]),
      state: state.toUpperCase(),
      countyName: row["County Name"] || "",
      isSanctioned,
      isSNP: row["Special Needs Plan (SNP) Indicator"]?.toLowerCase() === "yes",
      snpType: row["SNP Type"] || "",
      inNetworkMOOP: parsePremiumValue(
        row["In-Network Maximum Out-of-Pocket (MOOP) Amount"]
      ),
      status: isSanctioned ? "sanctioned" : "active",
      planYear: year,
    };

    plans.push(plan);
  }

  return plans;
}

/**
 * Deduplicate plans - the landscape file has one row per county
 * We'll keep unique plans and note which counties they serve
 */
function deduplicatePlans(plans: MAPlan[]): MAPlan[] {
  const seen = new Map<string, MAPlan>();

  for (const plan of plans) {
    // Use contract+plan+segment as unique key
    const key = `${plan.contractId}_${plan.planId}_${plan.segmentId}`;

    if (!seen.has(key)) {
      seen.set(key, plan);
    }
    // Keep first occurrence (they should be identical except county)
  }

  return Array.from(seen.values());
}

/**
 * Main conversion function
 */
async function convert(options: {
  inputPath: string;
  states: string[];
  year: number;
  outputDir: string;
  deduplicate: boolean;
}) {
  console.log(`Converting Medicare Advantage ${options.year} data...`);
  console.log(`Target states: ${options.states.join(", ")}`);

  // Read CSV file
  console.log(`Reading: ${options.inputPath}`);
  const csvContent = await fs.readFile(options.inputPath, "utf-8");

  // Parse CSV
  console.log("Parsing landscape CSV...");
  let plans = parseLandscapeCSV(csvContent, options.states, options.year);
  console.log(`Parsed ${plans.length} plan-county combinations`);

  // Optionally deduplicate
  if (options.deduplicate) {
    plans = deduplicatePlans(plans);
    console.log(`Deduplicated to ${plans.length} unique plans`);
  }

  // Ensure output directory exists
  await fs.mkdir(options.outputDir, { recursive: true });

  // Group by state and write
  const byState = new Map<string, MAPlan[]>();
  for (const plan of plans) {
    if (!byState.has(plan.state)) {
      byState.set(plan.state, []);
    }
    byState.get(plan.state)!.push(plan);
  }

  console.log("\nWriting output files:");
  for (const [state, statePlans] of byState) {
    const outputPath = path.join(
      options.outputDir,
      `${state.toLowerCase()}-plans.json`
    );
    await fs.writeFile(outputPath, JSON.stringify(statePlans, null, 2));
    console.log(`  ${outputPath} (${statePlans.length} plans)`);

    // Print summary for this state
    const carriers = new Set(statePlans.map((p) => p.organizationMarketingName));
    const planTypes = new Set(statePlans.map((p) => p.planType));
    const withPremium = statePlans.filter(
      (p) => p.monthlyConsolidatedPremium !== null
    );
    const withStars = statePlans.filter((p) => p.overallStarRating !== null);

    console.log(`    Carriers: ${carriers.size}`);
    console.log(`    Plan types: ${Array.from(planTypes).slice(0, 5).join(", ")}`);
    console.log(`    With premium: ${withPremium.length}/${statePlans.length}`);
    console.log(`    With star rating: ${withStars.length}/${statePlans.length}`);
  }

  // Create summary statistics
  const stats = {
    generatedAt: new Date().toISOString(),
    year: options.year,
    states: options.states,
    totalPlans: plans.length,
    byState: Object.fromEntries(
      Array.from(byState.entries()).map(([s, p]) => [s, p.length])
    ),
    carriers: Array.from(
      new Set(plans.map((p) => p.organizationMarketingName))
    ).sort(),
  };

  const statsPath = path.join(options.outputDir, "stats.json");
  await fs.writeFile(statsPath, JSON.stringify(stats, null, 2));
  console.log(`\nStats written to: ${statsPath}`);

  // Update metadata.json with new timestamp and state info
  for (const state of options.states) {
    await addMAState(state, options.year);
  }
  await updateMetadataTimestamp();
  console.log("Data version updated - clients will need re-analysis.");
}

// Parse command line arguments
function parseArgs(): {
  inputPath: string;
  states: string[];
  year: number;
  outputDir: string;
  deduplicate: boolean;
} {
  const args = process.argv.slice(2);
  const options: Record<string, string> = {};

  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace(/^--/, "");
    const value = args[i + 1];
    options[key] = value;
  }

  if (!options.input) {
    console.error("Usage: convert-ma-landscape.ts");
    console.error("  --input <path>     Path to Landscape CSV");
    console.error("  --year <year>      Plan year (e.g., 2026)");
    console.error("  --states <codes>   Comma-separated state codes (e.g., WA,ID,OR)");
    console.error("  --output <dir>     Output directory");
    console.error("  --dedupe           Deduplicate plans (one entry per plan, not per county)");
    process.exit(1);
  }

  return {
    inputPath: options.input,
    states: (options.states || "WA,ID,OR").split(",").map((s) => s.trim()),
    year: parseInt(options.year || "2026"),
    outputDir: options.output || "./public/data/ma/2026",
    deduplicate: "dedupe" in options || "deduplicate" in options,
  };
}

// Run
const options = parseArgs();
convert(options).catch((err) => {
  console.error("Conversion failed:", err);
  process.exit(1);
});
