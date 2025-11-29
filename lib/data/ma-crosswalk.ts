/**
 * Medicare Advantage Crosswalk Loader
 * Loads and provides lookup for CMS 2025-2026 plan crosswalk data
 */

import { cache } from "react";
import { promises as fs } from "fs";
import path from "path";
import type { Priority } from "@/types/danger";

// Crosswalk entry from the converted JSON
export interface MACrosswalkEntry {
  previousContractId: string;
  previousPlanId: string;
  previousPlanName: string;
  currentContractId: string | null;
  currentPlanId: string | null;
  currentPlanName: string | null;
  status: "terminated" | "crosswalked" | "service_area_reduction" | "service_area_expansion" | "renewed";
  priority: Priority;
  rawStatus: string;
}

// Base path for data files
const DATA_DIR = path.join(process.cwd(), "public", "data");

// Check if we're in a browser environment
const isBrowser = typeof window !== "undefined";

// Cache for the lookup map
let crosswalkLookupCache: Map<string, MACrosswalkEntry> | null = null;

/**
 * Load the crosswalk lookup map
 * Uses contract_planId as key for fast lookups
 */
async function loadCrosswalkLookup(): Promise<Map<string, MACrosswalkEntry>> {
  if (crosswalkLookupCache) {
    return crosswalkLookupCache;
  }

  try {
    if (isBrowser) {
      // Client-side: use fetch
      const response = await fetch("/data/ma/crosswalk/2025-2026-crosswalk-lookup.json");
      if (!response.ok) {
        console.warn("Crosswalk lookup not available");
        return new Map();
      }
      const data = await response.json();
      crosswalkLookupCache = new Map(Object.entries(data));
      return crosswalkLookupCache;
    } else {
      // Server-side: use fs
      const filePath = path.join(DATA_DIR, "ma/crosswalk/2025-2026-crosswalk-lookup.json");
      const content = await fs.readFile(filePath, "utf-8");
      const data = JSON.parse(content) as Record<string, MACrosswalkEntry>;
      crosswalkLookupCache = new Map(Object.entries(data));
      return crosswalkLookupCache;
    }
  } catch (error) {
    console.warn("Failed to load crosswalk lookup:", error);
    return new Map();
  }
}

/**
 * Look up a plan's crosswalk status by contract and plan ID
 * @param contractId - CMS contract ID (e.g., "H0562")
 * @param planId - Plan ID within the contract (e.g., "001")
 */
export const lookupCrosswalk = cache(
  async (contractId: string, planId: string): Promise<MACrosswalkEntry | null> => {
    const lookup = await loadCrosswalkLookup();
    const key = `${contractId}_${planId}`;
    return lookup.get(key) || null;
  }
);

/**
 * Look up a plan by searching for a matching name
 * Useful when we only have plan name and carrier
 * @param planName - Plan name to search for
 * @param carrierHint - Optional carrier name to help narrow results
 */
export async function lookupCrosswalkByName(
  planName: string,
  carrierHint?: string
): Promise<MACrosswalkEntry | null> {
  const lookup = await loadCrosswalkLookup();

  // Normalize for comparison
  const normalizedName = planName.toLowerCase().trim();

  for (const entry of lookup.values()) {
    const entryName = entry.previousPlanName.toLowerCase().trim();

    // Exact match
    if (entryName === normalizedName) {
      return entry;
    }

    // Partial match (plan name contains or is contained)
    if (entryName.includes(normalizedName) || normalizedName.includes(entryName)) {
      return entry;
    }
  }

  return null;
}

/**
 * Get all crosswalk entries with a specific status
 * Useful for getting all terminated or crosswalked plans
 */
export async function getCrosswalkByStatus(
  status: MACrosswalkEntry["status"]
): Promise<MACrosswalkEntry[]> {
  const lookup = await loadCrosswalkLookup();
  return Array.from(lookup.values()).filter(entry => entry.status === status);
}

/**
 * Get all crosswalk entries that require action (priority 1-3)
 */
export async function getActionableCrosswalks(): Promise<MACrosswalkEntry[]> {
  const lookup = await loadCrosswalkLookup();
  return Array.from(lookup.values()).filter(entry => entry.priority <= 3);
}

/**
 * Get crosswalk statistics
 */
export async function getCrosswalkStats(): Promise<{
  total: number;
  byStatus: Record<MACrosswalkEntry["status"], number>;
  byPriority: Record<Priority, number>;
  actionable: number;
}> {
  const lookup = await loadCrosswalkLookup();
  const entries = Array.from(lookup.values());

  const byStatus: Record<string, number> = {
    terminated: 0,
    crosswalked: 0,
    service_area_reduction: 0,
    service_area_expansion: 0,
    renewed: 0,
  };

  const byPriority: Record<number, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  for (const entry of entries) {
    byStatus[entry.status] = (byStatus[entry.status] || 0) + 1;
    byPriority[entry.priority] = (byPriority[entry.priority] || 0) + 1;
  }

  return {
    total: entries.length,
    byStatus: byStatus as Record<MACrosswalkEntry["status"], number>,
    byPriority: byPriority as Record<Priority, number>,
    actionable: entries.filter(e => e.priority <= 3).length,
  };
}

/**
 * Clear the crosswalk cache (useful for testing or reloading)
 */
export function clearCrosswalkCache(): void {
  crosswalkLookupCache = null;
}

/**
 * Check if crosswalk data is available
 */
export async function isCrosswalkAvailable(): Promise<boolean> {
  try {
    const lookup = await loadCrosswalkLookup();
    return lookup.size > 0;
  } catch {
    return false;
  }
}
