/**
 * County FIPS Code Utilities
 * Maps between county names and FIPS codes
 */

import { cache } from "react";
import path from "path";
import fs from "fs";

// County FIPS mapping loaded from enrollment data
let countyFipsMap: Record<string, string> | null = null;
let fipsToCountyMap: Record<string, { county: string; state: string }> | null = null;

/**
 * Load the county FIPS map from the enrollment data
 */
async function loadFipsMap(): Promise<Record<string, string>> {
  if (countyFipsMap) return countyFipsMap;

  try {
    // Try loading from public data
    const mapPath = path.join(
      process.cwd(),
      "public/data/ma/enrollment/county-fips-map.json"
    );

    if (fs.existsSync(mapPath)) {
      const data = fs.readFileSync(mapPath, "utf-8");
      countyFipsMap = JSON.parse(data);
      return countyFipsMap!;
    }
  } catch (error) {
    console.warn("Could not load county-fips-map.json:", error);
  }

  // Return empty map if file not found
  countyFipsMap = {};
  return countyFipsMap;
}

/**
 * Build reverse map (FIPS -> County/State)
 */
async function loadFipsToCountyMap(): Promise<
  Record<string, { county: string; state: string }>
> {
  if (fipsToCountyMap) return fipsToCountyMap;

  const fipsMap = await loadFipsMap();
  fipsToCountyMap = {};

  for (const [key, fips] of Object.entries(fipsMap)) {
    const [county, state] = key.split("|");
    fipsToCountyMap[fips] = { county, state };
  }

  return fipsToCountyMap;
}

/**
 * Get FIPS code for a county
 * @param countyName County name (e.g., "King", "Spokane")
 * @param state State abbreviation (e.g., "WA")
 * @returns FIPS code (e.g., "53033") or null if not found
 */
export const getCountyFips = cache(
  async (countyName: string, state: string): Promise<string | null> => {
    const fipsMap = await loadFipsMap();
    const key = `${countyName}|${state.toUpperCase()}`;
    return fipsMap[key] || null;
  }
);

/**
 * Get county name and state from FIPS code
 * @param fips FIPS code (e.g., "53033")
 * @returns Object with county and state, or null if not found
 */
export const getCountyFromFips = cache(
  async (fips: string): Promise<{ county: string; state: string } | null> => {
    const reverseMap = await loadFipsToCountyMap();
    return reverseMap[fips] || null;
  }
);

/**
 * Normalize county name for matching
 * Handles variations like "Grays Harbor" vs "Gray's Harbor"
 */
export function normalizeCountyName(county: string): string {
  return county
    .toLowerCase()
    .replace(/['']/g, "") // Remove apostrophes
    .replace(/\s+/g, " ") // Normalize whitespace
    .trim();
}

/**
 * Find FIPS code with fuzzy matching
 * Tries exact match first, then normalized match
 */
export async function findCountyFips(
  countyName: string,
  state: string
): Promise<string | null> {
  // Try exact match first
  const exact = await getCountyFips(countyName, state);
  if (exact) return exact;

  // Try normalized matching
  const fipsMap = await loadFipsMap();
  const normalizedInput = normalizeCountyName(countyName);

  for (const [key, fips] of Object.entries(fipsMap)) {
    const [county, keyState] = key.split("|");
    if (keyState !== state.toUpperCase()) continue;

    if (normalizeCountyName(county) === normalizedInput) {
      return fips;
    }
  }

  return null;
}

/**
 * Get all counties for a state
 */
export async function getCountiesForState(
  state: string
): Promise<{ county: string; fips: string }[]> {
  const fipsMap = await loadFipsMap();
  const counties: { county: string; fips: string }[] = [];

  for (const [key, fips] of Object.entries(fipsMap)) {
    const [county, keyState] = key.split("|");
    if (keyState === state.toUpperCase()) {
      counties.push({ county, fips });
    }
  }

  return counties.sort((a, b) => a.county.localeCompare(b.county));
}

/**
 * Get state code from FIPS (first 2 digits)
 */
export function getStateFromFips(fips: string): string | null {
  const stateCodeMap: Record<string, string> = {
    "16": "ID",
    "41": "OR",
    "53": "WA",
  };

  const stateCode = fips.substring(0, 2);
  return stateCodeMap[stateCode] || null;
}
