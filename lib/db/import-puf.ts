/**
 * CMS Public Use Files (PUF) Importer
 *
 * Parses and imports health plan data from CMS PUF CSV files.
 * Supported files: Plans, Rates, ServiceAreas
 *
 * Data source: https://data.cms.gov/marketplace-public-use-files
 */

import { parse } from "csv-parse/sync";
import { getDb, TABLES } from "./index";

// Types for parsed CSV data
export interface ParsedPlan {
  standardComponentId: string;
  hiosPlanId: string;
  planName: string;
  issuerId: string;
  issuerName: string;
  metalLevel: string;
  planType: string;
  planYear: number;
  isDentalOnly: boolean;
}

export interface ParsedRate {
  planId: string;
  ratingAreaId: string;
  age: string;
  individualRate: number;
}

export interface ParsedServiceArea {
  serviceAreaId: string;
  issuerId: string;
  stateCode: string;
  countyFips: string;
  countyName: string;
  isDentalOnly: boolean;
}

export interface ImportResult {
  success: boolean;
  plansImported: number;
  ratesApplied: number;
  serviceAreasImported: number;
  errors: string[];
}

// Known issuers by state (will be augmented from data)
const KNOWN_ISSUERS: Record<string, Record<string, string>> = {
  WA: {
    "18581": "Community Health Plan of Washington",
    "23371": "Kaiser Permanente",
    "38498": "LifeWise",
    "33653": "Premera Blue Cross",
    "80473": "Molina Healthcare",
    "95185": "Coordinated Care",
    "15988": "Dentegra",
  },
  ID: {},
  OR: {},
};

// Type for CSV row data
type CSVRow = Record<string, string>;

/**
 * Parse Plans CSV file
 * Filters out dental-only plans
 */
export function parsePlansCSV(csvContent: string): ParsedPlan[] {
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

    plans.push({
      standardComponentId: row["STANDARD COMPONENT ID"] || "",
      hiosPlanId,
      planName: row["PLAN MARKETING NAME"] || row["PLAN NAME"] || "",
      issuerId: row["ISSUER ID"] || "",
      issuerName: row["ISSUER NAME"] || "",
      metalLevel: row["METAL LEVEL"] || "",
      planType: row["PLAN TYPE"] || "",
      planYear: parseInt(row["BUSINESS YEAR"] || row["PLAN YEAR"] || "2025"),
      isDentalOnly: false,
    });
  }

  return plans;
}

/**
 * Parse Rates CSV file
 * Returns rates indexed by plan ID and rating area
 */
export function parseRatesCSV(csvContent: string): Map<string, ParsedRate[]> {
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
 * Get benchmark premium (Age 40) for a plan in a specific rating area
 */
export function getBenchmarkPremium(
  rates: ParsedRate[],
  ratingAreaId?: string
): number | null {
  // Filter by rating area if specified
  const filteredRates = ratingAreaId
    ? rates.filter((r) => r.ratingAreaId === ratingAreaId)
    : rates;

  // Find Age 40 rate (benchmark age for ACA)
  const age40Rate = filteredRates.find((r) => r.age === "40");
  if (age40Rate) {
    return age40Rate.individualRate;
  }

  // Fallback: try to find any adult rate
  const adultRate = filteredRates.find((r) => {
    const age = parseInt(r.age);
    return !isNaN(age) && age >= 21 && age <= 64;
  });

  return adultRate?.individualRate ?? null;
}

/**
 * Parse ServiceAreas CSV file
 * Parses county data from format "King - 53033"
 */
export function parseServiceAreasCSV(csvContent: string): ParsedServiceArea[] {
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as CSVRow[];

  const serviceAreas: ParsedServiceArea[] = [];

  for (const row of records) {
    // Skip dental-only service areas
    const isDentalOnly = row["DENTAL PLAN ONLY"]?.toLowerCase() === "yes" ||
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
      // Just FIPS code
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
      isDentalOnly: false,
    });
  }

  return serviceAreas;
}

/**
 * Import plans into the database
 */
export async function importPlans(
  plans: ParsedPlan[],
  rates: Map<string, ParsedRate[]>,
  state: string
): Promise<{ imported: number; ratesApplied: number; errors: string[] }> {
  const supabase = getDb();
  const errors: string[] = [];
  let imported = 0;
  let ratesApplied = 0;

  // Get or create issuer lookup
  const issuerLookup = new Map<string, string>();

  for (const plan of plans) {
    try {
      // Look up carrier name from issuer
      let carrierName = plan.issuerName || KNOWN_ISSUERS[state]?.[plan.issuerId] || `Issuer ${plan.issuerId}`;
      issuerLookup.set(plan.issuerId, carrierName);

      // Get benchmark premium from rates
      const planRates = rates.get(plan.hiosPlanId) || rates.get(plan.standardComponentId) || [];
      const monthlyPremium = getBenchmarkPremium(planRates);

      // Get first rating area for this plan
      const ratingArea = planRates[0]?.ratingAreaId || null;

      // Insert plan
      const { error } = await supabase.from(TABLES.PLANS).upsert(
        {
          external_id: plan.standardComponentId,
          hios_plan_id: plan.hiosPlanId,
          plan_name: plan.planName,
          carrier: carrierName,
          issuer_id: plan.issuerId,
          plan_type: plan.planType || null,
          metal_level: plan.metalLevel || null,
          monthly_premium: monthlyPremium,
          rating_area: ratingArea,
          status: "active",
          plan_year: plan.planYear,
        },
        {
          onConflict: "external_id",
        }
      );

      if (error) {
        errors.push(`Plan ${plan.planName}: ${error.message}`);
      } else {
        imported++;
        if (monthlyPremium) ratesApplied++;
      }
    } catch (err) {
      errors.push(`Plan ${plan.planName}: ${err}`);
    }
  }

  // Upsert issuers
  for (const [issuerId, issuerName] of issuerLookup) {
    // Create short code from name
    const shortCode = issuerName
      .split(" ")
      .map((word) => word[0])
      .join("")
      .toUpperCase()
      .substring(0, 10);

    await supabase.from(TABLES.ISSUERS).upsert(
      {
        issuer_id: issuerId,
        issuer_name: issuerName,
        short_code: shortCode,
        state,
      },
      {
        onConflict: "issuer_id",
      }
    );
  }

  return { imported, ratesApplied, errors };
}

/**
 * Import service areas into the database
 */
export async function importServiceAreas(
  serviceAreas: ParsedServiceArea[],
  planYear: number
): Promise<{ imported: number; errors: string[] }> {
  const supabase = getDb();
  const errors: string[] = [];
  let imported = 0;

  // Group service areas by service area ID
  const serviceAreasByPlan = new Map<string, ParsedServiceArea[]>();
  for (const sa of serviceAreas) {
    const key = sa.serviceAreaId;
    if (!serviceAreasByPlan.has(key)) {
      serviceAreasByPlan.set(key, []);
    }
    serviceAreasByPlan.get(key)!.push(sa);
  }

  // Get all plans with their external IDs
  const { data: plans } = await supabase
    .from(TABLES.PLANS)
    .select("id, external_id, hios_plan_id, rating_area")
    .eq("plan_year", planYear);

  if (!plans) {
    return { imported: 0, errors: ["Failed to fetch plans"] };
  }

  // For each plan, find matching service areas and insert
  for (const plan of plans) {
    // Get the issuer ID from the external ID (first 5 chars)
    const issuerId = plan.external_id?.substring(0, 5) || "";

    // Find service areas for this issuer
    const matchingAreas = serviceAreas.filter(
      (sa) => sa.issuerId === issuerId
    );

    for (const area of matchingAreas) {
      try {
        const { error } = await supabase.from(TABLES.PLAN_SERVICE_AREAS).upsert(
          {
            plan_id: plan.id,
            state: area.stateCode,
            county_fips: area.countyFips,
            county_name: area.countyName,
            is_active: true,
            plan_year: planYear,
            service_area_id: area.serviceAreaId,
          },
          {
            onConflict: "plan_id,county_fips,plan_year",
            ignoreDuplicates: true,
          }
        );

        if (error && !error.message.includes("duplicate")) {
          errors.push(`Service area ${area.countyName}: ${error.message}`);
        } else if (!error) {
          imported++;
        }
      } catch (err) {
        errors.push(`Service area ${area.countyName}: ${err}`);
      }
    }
  }

  return { imported, errors };
}

/**
 * Full import pipeline for a state's PUF data
 */
export async function importStatePUF(
  plansCSV: string,
  ratesCSV: string,
  serviceAreasCSV: string,
  state: string,
  planYear: number = 2025
): Promise<ImportResult> {
  const errors: string[] = [];
  let plansImported = 0;
  let ratesApplied = 0;
  let serviceAreasImported = 0;

  try {
    // Step 1: Parse all CSV files
    console.log(`Parsing ${state} PUF files...`);
    const plans = parsePlansCSV(plansCSV);
    const rates = parseRatesCSV(ratesCSV);
    const serviceAreas = parseServiceAreasCSV(serviceAreasCSV);

    console.log(`Parsed: ${plans.length} plans, ${rates.size} rate entries, ${serviceAreas.length} service areas`);

    // Step 2: Import plans with rates
    console.log("Importing plans...");
    const planResult = await importPlans(plans, rates, state);
    plansImported = planResult.imported;
    ratesApplied = planResult.ratesApplied;
    errors.push(...planResult.errors);

    // Step 3: Import service areas
    console.log("Importing service areas...");
    const saResult = await importServiceAreas(serviceAreas, planYear);
    serviceAreasImported = saResult.imported;
    errors.push(...saResult.errors);

    console.log(`Import complete: ${plansImported} plans, ${ratesApplied} rates, ${serviceAreasImported} service areas`);

    return {
      success: errors.length === 0,
      plansImported,
      ratesApplied,
      serviceAreasImported,
      errors,
    };
  } catch (err) {
    return {
      success: false,
      plansImported,
      ratesApplied,
      serviceAreasImported,
      errors: [...errors, `Import failed: ${err}`],
    };
  }
}

/**
 * Clear existing plan data for a state/year before re-import
 */
export async function clearStateData(state: string, planYear: number): Promise<void> {
  const supabase = getDb();

  // Get plan IDs for this state/year
  const { data: serviceAreas } = await supabase
    .from(TABLES.PLAN_SERVICE_AREAS)
    .select("plan_id")
    .eq("state", state)
    .eq("plan_year", planYear);

  const planIds = [...new Set(serviceAreas?.map((sa) => sa.plan_id) || [])];

  if (planIds.length > 0) {
    // Delete service areas
    await supabase
      .from(TABLES.PLAN_SERVICE_AREAS)
      .delete()
      .eq("state", state)
      .eq("plan_year", planYear);

    // Delete plans
    await supabase
      .from(TABLES.PLANS)
      .delete()
      .in("id", planIds);
  }

  console.log(`Cleared ${planIds.length} plans for ${state} ${planYear}`);
}
