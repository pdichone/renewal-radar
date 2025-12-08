#!/usr/bin/env npx ts-node
/**
 * ACA PUF (Public Use Files) to JSON Converter
 *
 * Converts CMS Marketplace PUF CSV files to static JSON for RenewalRadar
 *
 * Usage:
 * npx ts-node scripts/convert-aca-puf.ts \
 *   --plans ~/Downloads/washingtonsbepuf2025/WAPlans05022025.csv \
 *   --rates ~/Downloads/washingtonsbepuf2025/WARates05022025.csv \
 *   --service-areas ~/Downloads/washingtonsbepuf2025/WAServiceAreas05022025.csv \
 *   --state WA --year 2025 --output ./public/data/aca/2025
 */

import { parse } from "csv-parse/sync";
import { promises as fs } from "fs";
import path from "path";
import { updateMetadataTimestamp, addACAState } from "./utils/update-metadata";

// Types
interface ParsedPlan {
  id: string;
  standardComponentId: string;
  hiosPlanId: string;
  planName: string;
  planMarketingName: string;
  planType: string;
  metalLevel: string;
  issuerId: string;
  issuerName: string;
  monthlyPremium: number | null;
  status: "active" | "discontinued" | "suspended";
  planYear: number;
  ratingAreaPremiums: Record<string, number>;
  serviceAreaIds: string[];
}

interface ParsedRate {
  planId: string;
  ratingAreaId: string;
  age: string;
  individualRate: number;
}

interface ParsedServiceArea {
  serviceAreaId: string;
  issuerId: string;
  stateCode: string;
  countyFips: string;
  countyName: string;
}

interface ServiceAreaOutput {
  serviceAreaId: string;
  issuerId: string;
  state: string;
  counties: { fips: string; name: string }[];
}

// CSV Row type
type CSVRow = Record<string, string>;

// Known issuers by state
const KNOWN_ISSUERS: Record<string, Record<string, string>> = {
  WA: {
    "18581": "Community Health Plan of Washington",
    "23371": "Kaiser Permanente",
    "38498": "LifeWise",
    "33653": "Premera Blue Cross",
    "80473": "Molina Healthcare",
    "95185": "Coordinated Care",
  },
  ID: {
    "16842": "Blue Cross of Idaho",
    "41842": "Mountain Health CO-OP",
    "80473": "Molina Healthcare",
    "54172": "SelectHealth",
  },
  OR: {
    "70454": "BridgeSpan",
    "23371": "Kaiser Permanente",
    "80473": "Molina Healthcare",
    "68398": "Moda Health",
    "70285": "PacificSource Health Plans",
    "36096": "Providence Health Plan",
  },
};

/**
 * Parse Plans CSV file
 */
function parsePlansCSV(csvContent: string, state: string): ParsedPlan[] {
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as CSVRow[];

  const plans: ParsedPlan[] = [];

  for (const row of records) {
    // Skip dental-only plans
    const isDentalOnly = row["DENTAL ONLY PLAN"]?.toLowerCase() === "yes";
    if (isDentalOnly) continue;

    // Extract HIOS Plan ID (first 14 characters of PLAN ID)
    const planId = row["PLAN ID"] || row["STANDARD COMPONENT ID"] || "";
    const hiosPlanId = planId.substring(0, 14);
    const issuerId = row["ISSUER ID"] || "";

    // Get issuer name from row or lookup
    const issuerName =
      row["ISSUER NAME"] ||
      KNOWN_ISSUERS[state]?.[issuerId] ||
      `Issuer ${issuerId}`;

    plans.push({
      id: row["STANDARD COMPONENT ID"] || planId,
      standardComponentId: row["STANDARD COMPONENT ID"] || "",
      hiosPlanId,
      planName: row["PLAN MARKETING NAME"] || row["PLAN NAME"] || "",
      planMarketingName: row["PLAN MARKETING NAME"] || "",
      planType: row["PLAN TYPE"] || "",
      metalLevel: row["METAL LEVEL"] || "",
      issuerId,
      issuerName,
      monthlyPremium: null, // Will be filled from rates
      status: "active",
      planYear: parseInt(row["BUSINESS YEAR"] || row["PLAN YEAR"] || "2025"),
      ratingAreaPremiums: {},
      serviceAreaIds: [],
    });
  }

  return plans;
}

/**
 * Parse Rates CSV file
 */
function parseRatesCSV(csvContent: string): Map<string, ParsedRate[]> {
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as CSVRow[];

  const ratesByPlan = new Map<string, ParsedRate[]>();

  for (const row of records) {
    const planId = row["PLAN ID"] || "";
    const rate: ParsedRate = {
      planId,
      ratingAreaId: row["RATING AREA ID"] || "",
      age: row["AGE"] || "",
      individualRate: parseFloat(row["INDIVIDUAL RATE"] || "0"),
    };

    if (!ratesByPlan.has(planId)) {
      ratesByPlan.set(planId, []);
    }
    ratesByPlan.get(planId)!.push(rate);
  }

  return ratesByPlan;
}

/**
 * Get benchmark premium (Age 40) for a plan
 */
function getBenchmarkPremium(rates: ParsedRate[]): number | null {
  // Find Age 40 rate (benchmark age for ACA)
  const age40Rate = rates.find((r) => r.age === "40");
  if (age40Rate) {
    return age40Rate.individualRate;
  }

  // Fallback: try to find any adult rate
  const adultRate = rates.find((r) => {
    const age = parseInt(r.age);
    return !isNaN(age) && age >= 21 && age <= 64;
  });

  return adultRate?.individualRate ?? null;
}

/**
 * Get premiums by rating area
 */
function getPremiumsByRatingArea(
  rates: ParsedRate[]
): Record<string, number> {
  const premiums: Record<string, number> = {};

  // Group by rating area, take Age 40 rate for each
  const byArea = new Map<string, ParsedRate[]>();
  for (const rate of rates) {
    if (!byArea.has(rate.ratingAreaId)) {
      byArea.set(rate.ratingAreaId, []);
    }
    byArea.get(rate.ratingAreaId)!.push(rate);
  }

  for (const [areaId, areaRates] of byArea) {
    const age40Rate = areaRates.find((r) => r.age === "40");
    if (age40Rate) {
      premiums[areaId] = age40Rate.individualRate;
    }
  }

  return premiums;
}

/**
 * Parse ServiceAreas CSV file
 */
function parseServiceAreasCSV(csvContent: string): ParsedServiceArea[] {
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as CSVRow[];

  const serviceAreas: ParsedServiceArea[] = [];

  for (const row of records) {
    // Skip dental-only service areas
    const isDentalOnly =
      row["DENTAL PLAN ONLY"]?.toLowerCase() === "yes" ||
      row["DENTAL ONLY PLAN"]?.toLowerCase() === "yes";
    if (isDentalOnly) continue;

    // Parse county field: "King - 53033" or just the FIPS code
    const countyField = row["COUNTY"] || "";
    let countyName = "";
    let countyFips = "";

    if (countyField.includes(" - ")) {
      const parts = countyField.split(" - ");
      countyName = parts[0].trim();
      countyFips = parts[1].trim();
    } else {
      countyFips = countyField.trim();
      countyName = row["COUNTY NAME"] || "";
    }

    // Skip if no valid FIPS
    if (!countyFips) continue;

    serviceAreas.push({
      serviceAreaId: row["SERVICE AREA ID"] || "",
      issuerId: row["ISSUER ID"] || "",
      stateCode: row["STATE CODE"] || row["STATE"] || "",
      countyFips,
      countyName,
    });
  }

  return serviceAreas;
}

/**
 * Group service areas by ID
 */
function groupServiceAreas(
  serviceAreas: ParsedServiceArea[],
  state: string
): ServiceAreaOutput[] {
  const grouped = new Map<string, ServiceAreaOutput>();

  for (const sa of serviceAreas) {
    const key = sa.serviceAreaId;
    if (!grouped.has(key)) {
      grouped.set(key, {
        serviceAreaId: sa.serviceAreaId,
        issuerId: sa.issuerId,
        state: state,
        counties: [],
      });
    }
    grouped.get(key)!.counties.push({
      fips: sa.countyFips,
      name: sa.countyName,
    });
  }

  return Array.from(grouped.values());
}

/**
 * Main conversion function
 */
async function convert(options: {
  plansPath: string;
  ratesPath: string;
  serviceAreasPath: string;
  state: string;
  year: number;
  outputDir: string;
}) {
  console.log(`Converting ${options.state} ${options.year} ACA data...`);

  // Read CSV files
  const [plansCSV, ratesCSV, serviceAreasCSV] = await Promise.all([
    fs.readFile(options.plansPath, "utf-8"),
    fs.readFile(options.ratesPath, "utf-8"),
    fs.readFile(options.serviceAreasPath, "utf-8"),
  ]);

  // Parse CSVs
  console.log("Parsing CSV files...");
  const plans = parsePlansCSV(plansCSV, options.state);
  const rates = parseRatesCSV(ratesCSV);
  const serviceAreas = parseServiceAreasCSV(serviceAreasCSV);

  console.log(
    `Parsed: ${plans.length} plans, ${rates.size} rate groups, ${serviceAreas.length} service area entries`
  );

  // Enrich plans with rates
  console.log("Enriching plans with premium data...");
  for (const plan of plans) {
    const planRates =
      rates.get(plan.hiosPlanId) || rates.get(plan.standardComponentId) || [];
    plan.monthlyPremium = getBenchmarkPremium(planRates);
    plan.ratingAreaPremiums = getPremiumsByRatingArea(planRates);

    // Get unique rating areas as service area IDs
    const ratingAreas = new Set(planRates.map((r) => r.ratingAreaId));
    plan.serviceAreaIds = Array.from(ratingAreas);
  }

  // Group service areas
  const groupedServiceAreas = groupServiceAreas(serviceAreas, options.state);

  // Ensure output directory exists
  await fs.mkdir(options.outputDir, { recursive: true });

  // Write output files
  const plansOutputPath = path.join(
    options.outputDir,
    `${options.state.toLowerCase()}-plans.json`
  );
  const serviceAreasOutputPath = path.join(
    options.outputDir,
    `${options.state.toLowerCase()}-service-areas.json`
  );

  await fs.writeFile(plansOutputPath, JSON.stringify(plans, null, 2));
  await fs.writeFile(
    serviceAreasOutputPath,
    JSON.stringify(groupedServiceAreas, null, 2)
  );

  console.log(`\nOutput written to:`);
  console.log(`  Plans: ${plansOutputPath} (${plans.length} plans)`);
  console.log(
    `  Service Areas: ${serviceAreasOutputPath} (${groupedServiceAreas.length} areas)`
  );

  // Print summary
  const withPremium = plans.filter((p) => p.monthlyPremium !== null);
  const carriers = new Set(plans.map((p) => p.issuerName));
  console.log(`\nSummary:`);
  console.log(`  Plans with premium: ${withPremium.length}/${plans.length}`);
  console.log(`  Carriers: ${Array.from(carriers).join(", ")}`);
  console.log(`  Metal levels: ${new Set(plans.map((p) => p.metalLevel)).size}`);

  // Update metadata.json with new timestamp and state info
  await addACAState(options.state, options.year);
  await updateMetadataTimestamp();
  console.log("Data version updated - clients will need re-analysis.");
}

// Parse command line arguments
function parseArgs(): {
  plansPath: string;
  ratesPath: string;
  serviceAreasPath: string;
  state: string;
  year: number;
  outputDir: string;
} {
  const args = process.argv.slice(2);
  const options: Record<string, string> = {};

  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace(/^--/, "");
    const value = args[i + 1];
    options[key] = value;
  }

  if (!options.plans || !options.rates || !options["service-areas"]) {
    console.error("Usage: convert-aca-puf.ts");
    console.error("  --plans <path>          Path to Plans CSV");
    console.error("  --rates <path>          Path to Rates CSV");
    console.error("  --service-areas <path>  Path to ServiceAreas CSV");
    console.error("  --state <code>          State code (e.g., WA)");
    console.error("  --year <year>           Plan year (e.g., 2025)");
    console.error("  --output <dir>          Output directory");
    process.exit(1);
  }

  return {
    plansPath: options.plans,
    ratesPath: options.rates,
    serviceAreasPath: options["service-areas"],
    state: options.state || "WA",
    year: parseInt(options.year || "2025"),
    outputDir: options.output || "./public/data/aca/2025",
  };
}

// Run
const options = parseArgs();
convert(options).catch((err) => {
  console.error("Conversion failed:", err);
  process.exit(1);
});
