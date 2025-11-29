/**
 * CMS Enrollment Data Loader
 * Loads and queries enrollment data from CPSC files
 */

import { cache } from "react";
import path from "path";
import fs from "fs";
import { findCountyFips } from "./county-fips";

// Type definitions for enrollment data
export interface EnrollmentCounty {
  fipsCode: string;
  state: string;
  county: string;
  enrollment: number | null;
}

export interface EnrollmentPlan {
  contractId: string;
  planId: string;
  counties: EnrollmentCounty[];
  totalEnrollment: number;
}

export interface EnrollmentCountyData {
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

export interface EnrollmentData {
  metadata: {
    source: string;
    generatedAt: string;
    year: number;
    month: number;
    states: string[];
    totalRecords: number;
    totalEnrollment: number;
  };
  byPlan: Record<string, EnrollmentPlan>;
  byCounty: Record<string, EnrollmentCountyData>;
  countyFipsMap: Record<string, string>;
}

// Cache for enrollment data
let enrollmentDataCache: EnrollmentData | null = null;

/**
 * Load enrollment data from JSON file
 * Uses most recent available file
 */
export const loadEnrollmentData = cache(async (): Promise<EnrollmentData | null> => {
  if (enrollmentDataCache) return enrollmentDataCache;

  try {
    const enrollmentDir = path.join(
      process.cwd(),
      "public/data/ma/enrollment"
    );

    if (!fs.existsSync(enrollmentDir)) {
      console.warn("Enrollment data directory not found");
      return null;
    }

    // Find most recent cpsc-*.json file
    const files = fs.readdirSync(enrollmentDir);
    const cpscFiles = files
      .filter((f) => f.startsWith("cpsc-") && f.endsWith(".json"))
      .sort()
      .reverse();

    if (cpscFiles.length === 0) {
      console.warn("No CPSC enrollment files found");
      return null;
    }

    const latestFile = cpscFiles[0];
    const filePath = path.join(enrollmentDir, latestFile);

    console.log(`Loading enrollment data from: ${latestFile}`);
    const data = fs.readFileSync(filePath, "utf-8");
    enrollmentDataCache = JSON.parse(data);

    return enrollmentDataCache;
  } catch (error) {
    console.error("Error loading enrollment data:", error);
    return null;
  }
});

/**
 * Get enrollment for a specific plan
 * @param contractId Contract ID (e.g., "H0029")
 * @param planId Plan ID (e.g., "009")
 * @returns Plan enrollment data or null
 */
export async function getEnrollmentByPlan(
  contractId: string,
  planId: string
): Promise<EnrollmentPlan | null> {
  const data = await loadEnrollmentData();
  if (!data) return null;

  const key = `${contractId}_${planId}`;
  return data.byPlan[key] || null;
}

/**
 * Get enrollment for a specific plan in a specific county
 * @param contractId Contract ID
 * @param planId Plan ID
 * @param state State abbreviation
 * @param countyName County name
 * @returns Enrollment count or null if not available
 */
export async function getPlanEnrollmentInCounty(
  contractId: string,
  planId: string,
  state: string,
  countyName: string
): Promise<number | null> {
  const planData = await getEnrollmentByPlan(contractId, planId);
  if (!planData) return null;

  // Find county FIPS
  const fips = await findCountyFips(countyName, state);

  // Look for matching county in plan data
  for (const county of planData.counties) {
    if (fips && county.fipsCode === fips) {
      return county.enrollment;
    }
    // Also try direct county name match
    if (
      county.county.toLowerCase() === countyName.toLowerCase() &&
      county.state === state.toUpperCase()
    ) {
      return county.enrollment;
    }
  }

  return null;
}

/**
 * Get all enrollment data for a county
 * @param state State abbreviation
 * @param countyName County name
 * @returns County enrollment data or null
 */
export async function getCountyEnrollment(
  state: string,
  countyName: string
): Promise<EnrollmentCountyData | null> {
  const data = await loadEnrollmentData();
  if (!data) return null;

  // Get FIPS code for county
  const fips = await findCountyFips(countyName, state);

  if (fips && data.byCounty[fips]) {
    return data.byCounty[fips];
  }

  // Try direct lookup by state_county key
  const altKey = `${state.toUpperCase()}_${countyName}`;
  if (data.byCounty[altKey]) {
    return data.byCounty[altKey];
  }

  // Search by county name
  for (const [key, countyData] of Object.entries(data.byCounty)) {
    if (
      countyData.county.toLowerCase() === countyName.toLowerCase() &&
      countyData.state === state.toUpperCase()
    ) {
      return countyData;
    }
  }

  return null;
}

/**
 * Get total enrollment for a county
 */
export async function getTotalCountyEnrollment(
  state: string,
  countyName: string
): Promise<number> {
  const countyData = await getCountyEnrollment(state, countyName);
  return countyData?.totalEnrollment || 0;
}

/**
 * Get enrollment for multiple plans in a county
 * Useful for calculating orphaned members when plans terminate
 */
export async function getPlansEnrollmentInCounty(
  plans: { contractId: string; planId: string }[],
  state: string,
  countyName: string
): Promise<{
  total: number;
  byPlan: { contractId: string; planId: string; enrollment: number | null }[];
}> {
  const byPlan: { contractId: string; planId: string; enrollment: number | null }[] = [];
  let total = 0;

  for (const plan of plans) {
    const enrollment = await getPlanEnrollmentInCounty(
      plan.contractId,
      plan.planId,
      state,
      countyName
    );
    byPlan.push({
      contractId: plan.contractId,
      planId: plan.planId,
      enrollment,
    });
    if (enrollment !== null) {
      total += enrollment;
    }
  }

  return { total, byPlan };
}

/**
 * Get enrollment data metadata
 */
export async function getEnrollmentMetadata(): Promise<EnrollmentData["metadata"] | null> {
  const data = await loadEnrollmentData();
  return data?.metadata || null;
}

/**
 * Get top counties by enrollment
 */
export async function getTopCountiesByEnrollment(
  limit: number = 10
): Promise<EnrollmentCountyData[]> {
  const data = await loadEnrollmentData();
  if (!data) return [];

  return Object.values(data.byCounty)
    .sort((a, b) => b.totalEnrollment - a.totalEnrollment)
    .slice(0, limit);
}

/**
 * Get enrollment summary by state
 */
export async function getEnrollmentByState(): Promise<
  Record<string, { counties: number; totalEnrollment: number }>
> {
  const data = await loadEnrollmentData();
  if (!data) return {};

  const byState: Record<string, { counties: number; totalEnrollment: number }> = {};

  for (const county of Object.values(data.byCounty)) {
    if (!byState[county.state]) {
      byState[county.state] = { counties: 0, totalEnrollment: 0 };
    }
    byState[county.state].counties++;
    byState[county.state].totalEnrollment += county.totalEnrollment;
  }

  return byState;
}
