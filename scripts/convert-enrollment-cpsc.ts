/**
 * Convert CMS CPSC Enrollment Data to JSON
 *
 * Source: CMS Monthly Enrollment by Contract/Plan/State/County
 * Input: CPSC_Enrollment_Info_YYYY_MM.csv
 * Output: public/data/ma/enrollment/cpsc-YYYY-MM.json
 *
 * Usage:
 *   npx tsx scripts/convert-enrollment-cpsc.ts \
 *     --input ~/Downloads/CPSC_Enrollment_2025_11/CPSC_Enrollment_Info_2025_11.csv \
 *     --states WA,ID,OR \
 *     --output ./public/data/ma/enrollment
 */

import * as fs from "fs";
import * as path from "path";
import { parse } from "csv-parse/sync";
import { updateMetadataTimestamp } from "./utils/update-metadata";

interface CPSCRecord {
  contractId: string;
  planId: string;
  ssaCode: string;
  fipsCode: string;
  state: string;
  county: string;
  enrollment: number | null; // null = suppressed (10 or less)
}

interface EnrollmentOutput {
  metadata: {
    source: string;
    generatedAt: string;
    year: number;
    month: number;
    states: string[];
    totalRecords: number;
    totalEnrollment: number;
  };
  // Indexed by contractId_planId for fast lookup
  byPlan: Record<
    string,
    {
      contractId: string;
      planId: string;
      counties: {
        fipsCode: string;
        state: string;
        county: string;
        enrollment: number | null;
      }[];
      totalEnrollment: number;
    }
  >;
  // Indexed by fipsCode for county-level lookup
  byCounty: Record<
    string,
    {
      fipsCode: string;
      state: string;
      county: string;
      plans: {
        contractId: string;
        planId: string;
        enrollment: number | null;
      }[];
      totalEnrollment: number;
    }
  >;
  // County name to FIPS mapping
  countyFipsMap: Record<string, string>; // "King|WA" -> "53033"
}

function parseArgs(): {
  input: string;
  states: string[];
  output: string;
} {
  const args = process.argv.slice(2);
  let input = "";
  let states: string[] = ["WA", "ID", "OR"];
  let output = "./public/data/ma/enrollment";

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--input" && args[i + 1]) {
      input = args[i + 1];
      i++;
    } else if (args[i] === "--states" && args[i + 1]) {
      states = args[i + 1].split(",").map((s) => s.trim().toUpperCase());
      i++;
    } else if (args[i] === "--output" && args[i + 1]) {
      output = args[i + 1];
      i++;
    }
  }

  if (!input) {
    console.error("Usage: npx tsx scripts/convert-enrollment-cpsc.ts --input <path> [--states WA,ID,OR] [--output <path>]");
    process.exit(1);
  }

  return { input, states, output };
}

function parseEnrollment(value: string): number | null {
  const trimmed = value.trim().replace(/"/g, "");
  if (trimmed === "*" || trimmed === "") {
    return null; // Suppressed or missing
  }
  const num = parseInt(trimmed, 10);
  return isNaN(num) ? null : num;
}

function extractYearMonth(filename: string): { year: number; month: number } {
  // Extract from filename like CPSC_Enrollment_Info_2025_11.csv
  const match = filename.match(/(\d{4})_(\d{2})/);
  if (match) {
    return { year: parseInt(match[1], 10), month: parseInt(match[2], 10) };
  }
  // Default to current date
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

async function main() {
  const { input, states, output } = parseArgs();

  console.log(`Reading CPSC enrollment data from: ${input}`);
  console.log(`Filtering to states: ${states.join(", ")}`);

  // Read and parse CSV
  const csvContent = fs.readFileSync(input, "utf-8");
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  console.log(`Parsed ${records.length} total records`);

  // Filter to target states and parse
  const stateSet = new Set(states);
  const filteredRecords: CPSCRecord[] = [];

  for (const row of records) {
    const state = (row["State"] || "").trim().toUpperCase();
    if (!stateSet.has(state)) continue;

    filteredRecords.push({
      contractId: (row["Contract Number"] || "").trim().replace(/"/g, ""),
      planId: (row["Plan ID"] || "").trim().replace(/"/g, ""),
      ssaCode: (row["SSA State County Code"] || "").trim().replace(/"/g, ""),
      fipsCode: (row["FIPS State County Code"] || "").trim().replace(/"/g, ""),
      state: state,
      county: (row["County"] || "").trim().replace(/"/g, ""),
      enrollment: parseEnrollment(row["Enrollment"] || ""),
    });
  }

  console.log(`Filtered to ${filteredRecords.length} records in target states`);

  // Build output structure
  const byPlan: EnrollmentOutput["byPlan"] = {};
  const byCounty: EnrollmentOutput["byCounty"] = {};
  const countyFipsMap: Record<string, string> = {};

  let totalEnrollment = 0;

  for (const record of filteredRecords) {
    const planKey = `${record.contractId}_${record.planId}`;
    const countyKey = record.fipsCode || `${record.state}_${record.county}`;

    // Build countyFipsMap
    if (record.county && record.fipsCode) {
      const mapKey = `${record.county}|${record.state}`;
      countyFipsMap[mapKey] = record.fipsCode;
    }

    // Build byPlan index
    if (!byPlan[planKey]) {
      byPlan[planKey] = {
        contractId: record.contractId,
        planId: record.planId,
        counties: [],
        totalEnrollment: 0,
      };
    }
    byPlan[planKey].counties.push({
      fipsCode: record.fipsCode,
      state: record.state,
      county: record.county,
      enrollment: record.enrollment,
    });
    if (record.enrollment !== null) {
      byPlan[planKey].totalEnrollment += record.enrollment;
      totalEnrollment += record.enrollment;
    }

    // Build byCounty index
    if (!byCounty[countyKey]) {
      byCounty[countyKey] = {
        fipsCode: record.fipsCode,
        state: record.state,
        county: record.county,
        plans: [],
        totalEnrollment: 0,
      };
    }
    byCounty[countyKey].plans.push({
      contractId: record.contractId,
      planId: record.planId,
      enrollment: record.enrollment,
    });
    if (record.enrollment !== null) {
      byCounty[countyKey].totalEnrollment += record.enrollment;
    }
  }

  // Extract year/month from filename
  const { year, month } = extractYearMonth(path.basename(input));

  const outputData: EnrollmentOutput = {
    metadata: {
      source: path.basename(input),
      generatedAt: new Date().toISOString(),
      year,
      month,
      states,
      totalRecords: filteredRecords.length,
      totalEnrollment,
    },
    byPlan,
    byCounty,
    countyFipsMap,
  };

  // Create output directory if needed
  if (!fs.existsSync(output)) {
    fs.mkdirSync(output, { recursive: true });
  }

  // Write main enrollment file
  const outputFilename = `cpsc-${year}-${String(month).padStart(2, "0")}.json`;
  const outputPath = path.join(output, outputFilename);
  fs.writeFileSync(outputPath, JSON.stringify(outputData, null, 2));
  console.log(`\nWrote enrollment data to: ${outputPath}`);

  // Also write a separate county-fips-map.json for easier access
  const fipsMapPath = path.join(output, "county-fips-map.json");
  fs.writeFileSync(fipsMapPath, JSON.stringify(countyFipsMap, null, 2));
  console.log(`Wrote FIPS mapping to: ${fipsMapPath}`);

  // Print summary
  console.log("\n=== Summary ===");
  console.log(`Total records: ${filteredRecords.length}`);
  console.log(`Total enrollment (where reported): ${totalEnrollment.toLocaleString()}`);
  console.log(`Unique plans: ${Object.keys(byPlan).length}`);
  console.log(`Unique counties: ${Object.keys(byCounty).length}`);
  console.log(`County FIPS mappings: ${Object.keys(countyFipsMap).length}`);

  // Show top counties by enrollment
  console.log("\nTop 10 counties by enrollment:");
  const sortedCounties = Object.values(byCounty)
    .sort((a, b) => b.totalEnrollment - a.totalEnrollment)
    .slice(0, 10);

  for (const county of sortedCounties) {
    console.log(
      `  ${county.county}, ${county.state} (${county.fipsCode}): ${county.totalEnrollment.toLocaleString()} members, ${county.plans.length} plans`
    );
  }

  // Update metadata.json with new timestamp
  await updateMetadataTimestamp();
  console.log("Data version updated - clients will need re-analysis.");
}

main().catch(console.error);
