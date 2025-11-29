/**
 * Unified data access layer for RenewalRadar
 * Provides a single interface for accessing both ACA and MA plan data
 */

import type {
  UnifiedPlan,
  RawAcaPlan,
  RawMaPlan,
  PlanType,
  PlanQueryOptions,
  PlanStats,
  CrosswalkEntry,
} from "./types";
import {
  loadAcaPlans,
  loadMaPlans,
  loadCrosswalk,
  loadMetadata,
  getAvailableStates,
  getAvailableYears,
} from "./loaders";

// Re-export types
export * from "./types";

// Re-export loaders
export {
  loadAcaPlans,
  loadMaPlans,
  loadCrosswalk,
  loadMetadata,
  getAvailableStates,
  getAvailableYears,
} from "./loaders";

/**
 * Normalize ACA plan to unified format
 */
function normalizeAcaPlan(plan: RawAcaPlan, state: string): UnifiedPlan {
  return {
    id: plan.id,
    planName: plan.planName,
    planType: "ACA",
    carrier: plan.issuerName,
    premium: plan.monthlyPremium,
    status: plan.status,
    state: state.toUpperCase(),
    planYear: plan.planYear,
    previousYearPremium: plan.previousYearPremium,
    premiumChangePercent: plan.premiumChangePercent,
    acaData: {
      metalLevel: plan.metalLevel,
      hiosPlanId: plan.hiosPlanId,
      issuerId: plan.issuerId,
      planType: plan.planType,
      serviceAreaIds: plan.serviceAreaIds,
    },
  };
}

/**
 * Normalize MA plan to unified format
 */
function normalizeMaPlan(plan: RawMaPlan): UnifiedPlan {
  return {
    id: plan.id,
    planName: plan.planName,
    planType: "MA",
    carrier: plan.organizationMarketingName,
    premium: plan.monthlyConsolidatedPremium,
    status: plan.isSanctioned ? "sanctioned" : plan.status,
    state: plan.state,
    planYear: plan.planYear,
    previousYearPremium: plan.previousYearPremium,
    premiumChangePercent: plan.premiumChangePercent,
    maData: {
      contractId: plan.contractId,
      planId: plan.planId,
      segmentId: plan.segmentId,
      partCPremium: plan.partCPremium,
      partDBasicPremium: plan.partDBasicPremium,
      partDTotalPremium: plan.partDTotalPremium,
      starRating: plan.overallStarRating,
      partCStarRating: plan.partCStarRating,
      partDStarRating: plan.partDStarRating,
      planType: plan.planType,
      isSNP: plan.isSNP,
      snpType: plan.snpType,
      inNetworkMOOP: plan.inNetworkMOOP,
      countyName: plan.countyName,
    },
  };
}

/**
 * Get all plans for a state/year with optional filters
 * Uses metadata to determine available data years
 */
export async function getAllPlans(
  options: PlanQueryOptions = {}
): Promise<UnifiedPlan[]> {
  const {
    state = "WA",
    year,
    planTypes = ["ACA", "MA"],
    carrier,
    status,
    search,
    limit,
    offset = 0,
  } = options;

  // Load metadata to get available years
  const metadata = await loadMetadata();

  const allPlans: UnifiedPlan[] = [];

  // Load ACA plans if requested
  if (planTypes.includes("ACA")) {
    // Use specified year, or latest available year from metadata
    const acaYear = year || metadata?.aca.years[0] || new Date().getFullYear();
    // Only load if state has data
    if (!metadata || metadata.aca.states.includes(state.toUpperCase())) {
      const acaPlans = await loadAcaPlans(state, acaYear);
      allPlans.push(...acaPlans.map((p) => normalizeAcaPlan(p, state)));
    }
  }

  // Load MA plans if requested
  if (planTypes.includes("MA")) {
    // Use specified year, or latest available year from metadata
    const maYear = year || metadata?.ma.years[0] || new Date().getFullYear();
    // Only load if state has data
    if (!metadata || metadata.ma.states.includes(state.toUpperCase())) {
      const maPlans = await loadMaPlans(state, maYear);
      allPlans.push(...maPlans.map(normalizeMaPlan));
    }
  }

  // Apply filters
  let filtered = allPlans;

  if (carrier) {
    const carrierLower = carrier.toLowerCase();
    filtered = filtered.filter((p) =>
      p.carrier.toLowerCase().includes(carrierLower)
    );
  }

  if (status) {
    filtered = filtered.filter((p) => p.status === status);
  }

  if (search) {
    const searchLower = search.toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.planName.toLowerCase().includes(searchLower) ||
        p.carrier.toLowerCase().includes(searchLower) ||
        p.id.toLowerCase().includes(searchLower)
    );
  }

  // Apply pagination
  if (limit) {
    filtered = filtered.slice(offset, offset + limit);
  } else if (offset > 0) {
    filtered = filtered.slice(offset);
  }

  return filtered;
}

/**
 * Get a single plan by ID
 */
export async function getPlanById(
  id: string,
  state: string,
  year: number
): Promise<UnifiedPlan | null> {
  const plans = await getAllPlans({ state, year });
  return plans.find((p) => p.id === id) || null;
}

/**
 * Find plan by name and carrier (fuzzy matching)
 */
export async function findMatchingPlan(
  planName: string,
  carrier: string,
  state: string,
  year: number
): Promise<UnifiedPlan | null> {
  const plans = await getAllPlans({ state, year });

  // Normalize for comparison
  const normalizeName = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const targetName = normalizeName(planName);
  const targetCarrier = normalizeName(carrier);

  // Try exact match first
  let match = plans.find(
    (p) =>
      normalizeName(p.planName) === targetName &&
      normalizeName(p.carrier) === targetCarrier
  );

  if (match) return match;

  // Try partial name match with carrier
  match = plans.find(
    (p) =>
      normalizeName(p.planName).includes(targetName) &&
      normalizeName(p.carrier).includes(targetCarrier)
  );

  if (match) return match;

  // Try carrier only match with similar name
  const carrierMatches = plans.filter((p) =>
    normalizeName(p.carrier).includes(targetCarrier)
  );

  // Score by name similarity
  const scored = carrierMatches.map((p) => {
    const pName = normalizeName(p.planName);
    let score = 0;
    // Count matching words
    const targetWords = targetName.split(/\s+/);
    for (const word of targetWords) {
      if (pName.includes(word)) score++;
    }
    return { plan: p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.score > 0 ? scored[0].plan : null;
}

/**
 * Get plan termination/change info from crosswalk
 */
export async function getTerminatedPlans(
  planType: PlanType,
  fromYear: number,
  toYear: number
): Promise<CrosswalkEntry[]> {
  const crosswalk = await loadCrosswalk(planType, fromYear, toYear);
  if (!crosswalk) return [];

  return crosswalk.entries.filter((e) => e.status === "terminated");
}

/**
 * Check if a plan is terminated in next year
 */
export async function isPlanTerminated(
  planId: string,
  planType: PlanType,
  currentYear: number
): Promise<{ terminated: boolean; entry?: CrosswalkEntry }> {
  const crosswalk = await loadCrosswalk(planType, currentYear, currentYear + 1);
  if (!crosswalk) return { terminated: false };

  const entry = crosswalk.entries.find(
    (e) => e.previousPlanId === planId && e.status === "terminated"
  );

  return { terminated: !!entry, entry };
}

/**
 * Get premium change for a plan between years
 */
export async function getPremiumChange(
  planId: string,
  planType: PlanType,
  fromYear: number,
  toYear: number
): Promise<{ change: number | null; percent: number | null }> {
  const crosswalk = await loadCrosswalk(planType, fromYear, toYear);
  if (!crosswalk) return { change: null, percent: null };

  const entry = crosswalk.entries.find((e) => e.previousPlanId === planId);
  if (!entry || !entry.previousPremium || !entry.currentPremium) {
    return { change: null, percent: null };
  }

  const change = entry.currentPremium - entry.previousPremium;
  const percent = (change / entry.previousPremium) * 100;

  return { change, percent };
}

/**
 * Get statistics for plans
 */
export async function getPlanStats(
  options: PlanQueryOptions = {}
): Promise<PlanStats> {
  const plans = await getAllPlans(options);

  const stats: PlanStats = {
    total: plans.length,
    byType: { ACA: 0, MA: 0 },
    byStatus: { active: 0, discontinued: 0, sanctioned: 0 },
    byState: {},
    byCarrier: {},
    averagePremium: null,
    premiumRange: { min: null, max: null },
  };

  let premiumSum = 0;
  let premiumCount = 0;

  for (const plan of plans) {
    // By type
    stats.byType[plan.planType]++;

    // By status
    if (plan.status in stats.byStatus) {
      stats.byStatus[plan.status as keyof typeof stats.byStatus]++;
    }

    // By state
    stats.byState[plan.state] = (stats.byState[plan.state] || 0) + 1;

    // By carrier
    stats.byCarrier[plan.carrier] = (stats.byCarrier[plan.carrier] || 0) + 1;

    // Premium stats
    if (plan.premium !== null) {
      premiumSum += plan.premium;
      premiumCount++;
      if (stats.premiumRange.min === null || plan.premium < stats.premiumRange.min) {
        stats.premiumRange.min = plan.premium;
      }
      if (stats.premiumRange.max === null || plan.premium > stats.premiumRange.max) {
        stats.premiumRange.max = plan.premium;
      }
    }
  }

  if (premiumCount > 0) {
    stats.averagePremium = premiumSum / premiumCount;
  }

  return stats;
}

/**
 * Get unique carriers for a state/year
 */
export async function getCarriers(
  state: string,
  year: number,
  planType?: PlanType
): Promise<string[]> {
  const plans = await getAllPlans({
    state,
    year,
    planTypes: planType ? [planType] : ["ACA", "MA"],
  });

  const carriers = new Set(plans.map((p) => p.carrier));
  return Array.from(carriers).sort();
}

/**
 * Get current and next plan year
 */
export function getPlanYears(): { current: number; next: number } {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();

  // After October, next year's plans are available
  if (month >= 9) {
    return { current: year, next: year + 1 };
  }
  return { current: year, next: year };
}
