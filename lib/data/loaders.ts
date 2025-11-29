/**
 * Data loaders for static JSON plan files
 * Uses React cache for efficient server-side caching
 */

import { cache } from "react";
import { promises as fs } from "fs";
import path from "path";
import type {
  RawAcaPlan,
  RawMaPlan,
  AcaServiceArea,
  PlanCrosswalk,
  DataMetadata,
  PlanType,
} from "./types";

// Base path for data files
const DATA_DIR = path.join(process.cwd(), "public", "data");

// Check if we're in a browser environment
const isBrowser = typeof window !== "undefined";

/**
 * Load JSON file from public directory
 * Works both server-side (fs) and client-side (fetch)
 */
async function loadJSON<T>(filePath: string): Promise<T | null> {
  try {
    if (isBrowser) {
      // Client-side: use fetch
      const response = await fetch(filePath);
      if (!response.ok) return null;
      return response.json();
    } else {
      // Server-side: use fs
      const fullPath = path.join(DATA_DIR, filePath.replace("/data/", ""));
      const data = await fs.readFile(fullPath, "utf-8");
      return JSON.parse(data);
    }
  } catch {
    console.warn(`Failed to load data file: ${filePath}`);
    return null;
  }
}

/**
 * Load ACA plans for a state and year
 * Cached using React cache for deduplication
 */
export const loadAcaPlans = cache(
  async (state: string, year: number): Promise<RawAcaPlan[]> => {
    const filePath = `/data/aca/${year}/${state.toLowerCase()}-plans.json`;
    const data = await loadJSON<RawAcaPlan[]>(filePath);
    return data || [];
  }
);

/**
 * Load Medicare Advantage plans for a state and year
 * Cached using React cache for deduplication
 */
export const loadMaPlans = cache(
  async (state: string, year: number): Promise<RawMaPlan[]> => {
    const filePath = `/data/ma/${year}/${state.toLowerCase()}-plans.json`;
    const data = await loadJSON<RawMaPlan[]>(filePath);
    return data || [];
  }
);

/**
 * Load ACA service areas for a state and year
 */
export const loadAcaServiceAreas = cache(
  async (state: string, year: number): Promise<AcaServiceArea[]> => {
    const filePath = `/data/aca/${year}/${state.toLowerCase()}-service-areas.json`;
    const data = await loadJSON<AcaServiceArea[]>(filePath);
    return data || [];
  }
);

/**
 * Load crosswalk file for year-over-year plan transitions
 */
export const loadCrosswalk = cache(
  async (
    planType: PlanType,
    fromYear: number,
    toYear: number
  ): Promise<PlanCrosswalk | null> => {
    const typeDir = planType.toLowerCase();
    const filePath = `/data/${typeDir}/crosswalk/${fromYear}-${toYear}-crosswalk.json`;
    return loadJSON<PlanCrosswalk>(filePath);
  }
);

/**
 * Load data metadata
 */
export const loadMetadata = cache(async (): Promise<DataMetadata | null> => {
  return loadJSON<DataMetadata>("/data/metadata.json");
});

/**
 * Check if data exists for a state/year/type combination
 */
export async function dataExists(
  planType: PlanType,
  state: string,
  year: number
): Promise<boolean> {
  try {
    const typeDir = planType.toLowerCase();
    const filePath = path.join(
      DATA_DIR,
      typeDir,
      year.toString(),
      `${state.toLowerCase()}-plans.json`
    );
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get list of available states for a plan type and year
 */
export async function getAvailableStates(
  planType: PlanType,
  year: number
): Promise<string[]> {
  try {
    const typeDir = planType.toLowerCase();
    const dirPath = path.join(DATA_DIR, typeDir, year.toString());
    const files = await fs.readdir(dirPath);
    return files
      .filter((f) => f.endsWith("-plans.json"))
      .map((f) => f.replace("-plans.json", "").toUpperCase());
  } catch {
    return [];
  }
}

/**
 * Get list of available years for a plan type
 */
export async function getAvailableYears(planType: PlanType): Promise<number[]> {
  try {
    const typeDir = planType.toLowerCase();
    const dirPath = path.join(DATA_DIR, typeDir);
    const items = await fs.readdir(dirPath, { withFileTypes: true });
    return items
      .filter((item) => item.isDirectory() && /^\d{4}$/.test(item.name))
      .map((item) => parseInt(item.name))
      .sort((a, b) => b - a); // Newest first
  } catch {
    return [];
  }
}

/**
 * Load all plans for multiple states
 */
export async function loadPlansForStates(
  planType: PlanType,
  states: string[],
  year: number
): Promise<(RawAcaPlan | RawMaPlan)[]> {
  const loadFn = planType === "ACA" ? loadAcaPlans : loadMaPlans;
  const results = await Promise.all(states.map((state) => loadFn(state, year)));
  return results.flat();
}

/**
 * Preload all data for faster subsequent access
 * Useful for build-time or startup caching
 */
export async function preloadAllData(): Promise<void> {
  const metadata = await loadMetadata();
  if (!metadata) return;

  const promises: Promise<unknown>[] = [];

  // Preload ACA data
  for (const year of metadata.aca.years) {
    for (const state of metadata.aca.states) {
      promises.push(loadAcaPlans(state, year));
    }
  }

  // Preload MA data
  for (const year of metadata.ma.years) {
    for (const state of metadata.ma.states) {
      promises.push(loadMaPlans(state, year));
    }
  }

  await Promise.all(promises);
}
