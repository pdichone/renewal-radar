/**
 * ZIP Code to County Mapping Utilities
 * Uses HUD USPS Crosswalk API for ZIP → County FIPS mapping
 */

import { cache } from "react";
import path from "path";
import fs from "fs";

export interface ZipCountyMapping {
  zip: string;
  countyFips: string; // Full 5-digit FIPS (state + county)
  state: string;
  city: string;
  residentialRatio: number; // % of ZIP in this county
  businessRatio: number;
  totalRatio: number;
}

export interface CountyZipsData {
  fipsCode: string;
  state: string;
  county: string;
  zips: {
    zip: string;
    city: string;
    residentialRatio: number;
  }[];
}

// Cache for ZIP data
let zipDataCache: Map<string, ZipCountyMapping[]> | null = null;

/**
 * Load ZIP-County data from cache file or fetch from API
 */
async function loadZipData(): Promise<Map<string, ZipCountyMapping[]>> {
  if (zipDataCache) return zipDataCache;

  // Try loading from cached file first
  const cachePath = path.join(
    process.cwd(),
    "public/data/geo/zip-county-cache.json"
  );

  if (fs.existsSync(cachePath)) {
    try {
      const data = fs.readFileSync(cachePath, "utf-8");
      const parsed = JSON.parse(data);
      zipDataCache = new Map(Object.entries(parsed));
      return zipDataCache;
    } catch (error) {
      console.warn("Could not load ZIP cache:", error);
    }
  }

  // Return empty map if no cache
  zipDataCache = new Map();
  return zipDataCache;
}

/**
 * Save ZIP data to cache file
 */
async function saveZipCache(data: Map<string, ZipCountyMapping[]>): Promise<void> {
  const cachePath = path.join(
    process.cwd(),
    "public/data/geo/zip-county-cache.json"
  );

  const cacheDir = path.dirname(cachePath);
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true });
  }

  const obj = Object.fromEntries(data);
  fs.writeFileSync(cachePath, JSON.stringify(obj, null, 2));
}

/**
 * Fetch ZIP-County data from HUD API for a state
 * Requires HUD_API_KEY environment variable
 */
export async function fetchZipDataForState(
  state: string
): Promise<ZipCountyMapping[]> {
  const apiKey = process.env.HUD_API_KEY;
  if (!apiKey) {
    console.warn("HUD_API_KEY not set, cannot fetch ZIP data");
    return [];
  }

  try {
    // HUD API endpoint for ZIP-County crosswalk
    const url = `https://www.huduser.gov/hudapi/public/usps?type=2&query=${state.toUpperCase()}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      console.error(`HUD API error: ${response.status} ${response.statusText}`);
      return [];
    }

    const data = await response.json();

    // HUD API returns results nested under data.data.results
    const results = data.data?.results;
    if (!results || !Array.isArray(results)) {
      console.warn("HUD API returned unexpected structure:", Object.keys(data));
      return [];
    }

    // Transform API response to our format
    const mappings: ZipCountyMapping[] = results.map(
      (r: {
        zip: string;
        geoid: string;
        state: string;
        city: string;
        res_ratio: number;
        bus_ratio: number;
        tot_ratio: number;
      }) => ({
        zip: r.zip,
        countyFips: r.geoid.substring(0, 5), // First 5 digits = county FIPS
        state: r.state,
        city: r.city,
        residentialRatio: r.res_ratio,
        businessRatio: r.bus_ratio,
        totalRatio: r.tot_ratio,
      })
    );

    // Update cache
    const cache = await loadZipData();
    cache.set(state.toUpperCase(), mappings);
    await saveZipCache(cache);

    return mappings;
  } catch (error) {
    console.error("Error fetching ZIP data:", error);
    return [];
  }
}

/**
 * Get all ZIPs for a state (from cache or API)
 */
export const getZipsForState = cache(
  async (state: string): Promise<ZipCountyMapping[]> => {
    const cache = await loadZipData();
    const stateUpper = state.toUpperCase();

    if (cache.has(stateUpper)) {
      return cache.get(stateUpper)!;
    }

    // Fetch from API if not cached
    return fetchZipDataForState(stateUpper);
  }
);

/**
 * Get all ZIPs in a specific county
 * @param countyFips 5-digit county FIPS code
 * @param state State abbreviation (for loading data)
 */
export async function getZipsInCounty(
  countyFips: string,
  state: string
): Promise<ZipCountyMapping[]> {
  const stateZips = await getZipsForState(state);

  return stateZips
    .filter((z) => z.countyFips === countyFips)
    .sort((a, b) => b.residentialRatio - a.residentialRatio);
}

/**
 * Estimate ZIP-level enrollment distribution
 * Distributes county enrollment proportionally by residential ratio
 */
export function estimateZipEnrollment(
  totalCountyEnrollment: number,
  zips: ZipCountyMapping[]
): Map<string, number> {
  const result = new Map<string, number>();

  // Calculate total residential ratio
  const totalRatio = zips.reduce((sum, z) => sum + z.residentialRatio, 0);

  if (totalRatio === 0) {
    // Equal distribution if no ratio data
    const perZip = Math.floor(totalCountyEnrollment / zips.length);
    for (const zip of zips) {
      result.set(zip.zip, perZip);
    }
    return result;
  }

  // Proportional distribution
  for (const zip of zips) {
    const estimated = Math.round(
      totalCountyEnrollment * (zip.residentialRatio / totalRatio)
    );
    result.set(zip.zip, estimated);
  }

  return result;
}

/**
 * Get top ZIPs by estimated enrollment in a county
 */
export async function getTopZipsInCounty(
  countyFips: string,
  state: string,
  totalEnrollment: number,
  limit: number = 10
): Promise<
  {
    zip: string;
    city: string;
    estimatedEnrollment: number;
    residentialRatio: number;
  }[]
> {
  const zips = await getZipsInCounty(countyFips, state);

  if (zips.length === 0) {
    return [];
  }

  const enrollmentByZip = estimateZipEnrollment(totalEnrollment, zips);

  return zips
    .map((z) => ({
      zip: z.zip,
      city: z.city,
      estimatedEnrollment: enrollmentByZip.get(z.zip) || 0,
      residentialRatio: z.residentialRatio,
    }))
    .sort((a, b) => b.estimatedEnrollment - a.estimatedEnrollment)
    .slice(0, limit);
}

/**
 * Get ZIPs formatted for mailing list export
 */
export async function getZipMailingList(
  countyFips: string,
  state: string,
  totalEnrollment: number
): Promise<string[]> {
  const topZips = await getTopZipsInCounty(countyFips, state, totalEnrollment);
  return topZips.map((z) => z.zip);
}

/**
 * Preload ZIP data for multiple states
 * Call this during app startup or data refresh
 */
export async function preloadZipData(states: string[]): Promise<void> {
  for (const state of states) {
    await getZipsForState(state);
  }
}
