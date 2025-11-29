/**
 * Market Opportunity Detector
 * Identifies new business opportunities when carriers exit counties or terminate plans
 * Now enhanced with CMS enrollment data for actual member counts
 */

import { loadMaPlans } from "@/lib/data/loaders";
import type { RawMaPlan } from "@/lib/data/types";
import { getCrosswalkByStatus, getActionableCrosswalks, type MACrosswalkEntry } from "@/lib/data/ma-crosswalk";
import { getPlanEnrollmentInCounty, getPlansEnrollmentInCounty } from "@/lib/data/enrollment-loader";
import { findCountyFips } from "@/lib/data/county-fips";
import { getTopZipsInCounty } from "@/lib/data/zip-county";
import type {
  MarketOpportunity,
  OpportunitySummary,
  TerminatedPlan,
  AlternativeCarrier,
  AlternativePlan,
  ZipTarget,
} from "@/types/opportunities";

// Current plan year
const CURRENT_YEAR = 2026;

/**
 * Detect market opportunities across specified states
 */
export async function detectMarketOpportunities(
  states: string[]
): Promise<MarketOpportunity[]> {
  const opportunities: MarketOpportunity[] = [];

  // 1. Load all MA plans for the states
  const allPlans: RawMaPlan[] = [];
  for (const state of states) {
    const plans = await loadMaPlans(state.toUpperCase(), CURRENT_YEAR);
    allPlans.push(...plans);
  }

  // 2. Get actionable crosswalk entries (terminated, crosswalked, service_area_reduction)
  const terminatedEntries = await getCrosswalkByStatus("terminated");
  const crosswalkedEntries = await getCrosswalkByStatus("crosswalked");
  const sarEntries = await getCrosswalkByStatus("service_area_reduction");

  const actionableEntries = [...terminatedEntries, ...crosswalkedEntries, ...sarEntries];

  // 3. Create a lookup map for plans by contract_planId
  const plansByContractPlan = new Map<string, RawMaPlan[]>();
  for (const plan of allPlans) {
    const key = `${plan.contractId}_${plan.planId}`;
    if (!plansByContractPlan.has(key)) {
      plansByContractPlan.set(key, []);
    }
    plansByContractPlan.get(key)!.push(plan);
  }

  // 4. Group terminated plans by county
  // We need to match crosswalk entries to plan data to get county info
  const terminatedByCounty = new Map<string, TerminatedPlan[]>();

  for (const entry of actionableEntries) {
    const key = `${entry.previousContractId}_${entry.previousPlanId}`;
    const matchingPlans = plansByContractPlan.get(key);

    if (matchingPlans && matchingPlans.length > 0) {
      // Plan exists in our state data
      for (const plan of matchingPlans) {
        const countyKey = `${plan.countyName}|${plan.state}`;

        if (!terminatedByCounty.has(countyKey)) {
          terminatedByCounty.set(countyKey, []);
        }

        terminatedByCounty.get(countyKey)!.push({
          contractId: entry.previousContractId,
          planId: entry.previousPlanId,
          carrier: plan.organizationMarketingName,
          planName: entry.previousPlanName,
          planType: plan.planType,
          previousPremium: (plan.partCPremium || 0) + (plan.partDTotalPremium || 0),
          crosswalkStatus: entry.status as TerminatedPlan["crosswalkStatus"],
          // Will be populated with enrollment data below
          estimatedMembers: undefined,
        });
      }
    }
  }

  // 5. For each county with terminations, build the opportunity and fetch enrollment
  for (const [countyKey, terminated] of terminatedByCounty) {
    const [county, state] = countyKey.split("|");

    // Get county FIPS for enrollment lookup
    const countyFips = await findCountyFips(county, state);

    // Fetch enrollment data for terminated plans
    const uniquePlans = deduplicateTerminated(terminated);
    const enrollmentResult = await getPlansEnrollmentInCounty(
      uniquePlans.map((t) => ({ contractId: t.contractId, planId: t.planId })),
      state,
      county
    );

    // Update terminated plans with enrollment data
    const enrollmentByPlan = new Map<string, number | null>();
    for (const item of enrollmentResult.byPlan) {
      enrollmentByPlan.set(`${item.contractId}_${item.planId}`, item.enrollment);
    }

    // Update each terminated plan with its enrollment
    for (const plan of uniquePlans) {
      const key = `${plan.contractId}_${plan.planId}`;
      plan.estimatedMembers = enrollmentByPlan.get(key) ?? undefined;
    }

    // Calculate total orphaned members
    const estimatedOrphanedMembers = enrollmentResult.total || undefined;

    // Find active alternative plans in the same county
    const alternativePlans = allPlans.filter(
      (p) =>
        p.countyName === county &&
        p.state === state &&
        p.status === "active" &&
        !p.isSanctioned
    );

    // Don't include plans that are being terminated in alternatives
    const terminatedIds = new Set(
      terminated.map((t) => `${t.contractId}_${t.planId}`)
    );
    const validAlternatives = alternativePlans.filter(
      (p) => !terminatedIds.has(`${p.contractId}_${p.planId}`)
    );

    // Group alternatives by carrier
    const alternativeCarriers = groupPlansByCarrier(validAlternatives);

    // Calculate aggregates
    const avgTerminatedPremium = calculateAvgPremium(terminated.map((t) => t.previousPremium));
    const avgAlternativePremium = calculateAvgPremium(
      validAlternatives.map((p) => (p.partCPremium || 0) + (p.partDTotalPremium || 0))
    );

    // Calculate opportunity score - now weighted by member count
    const score = calculateOpportunityScore(
      uniquePlans.length,
      validAlternatives.length,
      avgTerminatedPremium && avgAlternativePremium
        ? avgTerminatedPremium - avgAlternativePremium
        : undefined,
      estimatedOrphanedMembers
    );

    // Group exiting carriers with member counts
    const exitingCarriers = groupExitingCarriersWithEnrollment(uniquePlans);

    // Fetch top ZIP codes for targeting (if we have county FIPS and enrollment)
    let topZips: ZipTarget[] | undefined;
    if (countyFips && estimatedOrphanedMembers) {
      try {
        const zipData = await getTopZipsInCounty(
          countyFips,
          state,
          estimatedOrphanedMembers,
          10 // Top 10 ZIPs
        );
        if (zipData.length > 0) {
          topZips = zipData;
        }
      } catch (error) {
        // ZIP data is optional, don't fail if unavailable
        console.warn(`Could not fetch ZIP data for ${county}, ${state}:`, error);
      }
    }

    opportunities.push({
      id: `${state}-${county.replace(/\s+/g, "-").toLowerCase()}`,
      county,
      countyFips: countyFips || undefined,
      state,
      opportunityScore: score,
      terminatedPlans: uniquePlans,
      exitingCarriers,
      alternativeCarriers,
      totalTerminatedPlans: uniquePlans.length,
      totalAlternativePlans: validAlternatives.length,
      estimatedOrphanedMembers,
      avgTerminatedPremium,
      avgAlternativePremium,
      premiumSavingsOpportunity:
        avgTerminatedPremium && avgAlternativePremium
          ? avgTerminatedPremium - avgAlternativePremium
          : undefined,
      topZips,
      detectedAt: new Date().toISOString(),
    });
  }

  // Sort by opportunity score (highest first)
  return opportunities.sort((a, b) => b.opportunityScore - a.opportunityScore);
}

/**
 * Get summary of all opportunities
 */
export async function getOpportunitySummary(
  states: string[]
): Promise<OpportunitySummary> {
  const opportunities = await detectMarketOpportunities(states);

  const byState: Record<string, number> = {};
  let totalTerminatedPlans = 0;
  let totalOrphanedMembers = 0;
  const affectedCarriers = new Set<string>();

  for (const opp of opportunities) {
    byState[opp.state] = (byState[opp.state] || 0) + 1;
    totalTerminatedPlans += opp.totalTerminatedPlans;
    if (opp.estimatedOrphanedMembers) {
      totalOrphanedMembers += opp.estimatedOrphanedMembers;
    }
    for (const carrier of opp.exitingCarriers) {
      affectedCarriers.add(carrier.carrier);
    }
  }

  return {
    totalOpportunities: opportunities.length,
    byState,
    hotCounties: opportunities.slice(0, 5).map((o) => ({
      county: o.county,
      state: o.state,
      score: o.opportunityScore,
      terminatedPlans: o.totalTerminatedPlans,
      estimatedOrphanedMembers: o.estimatedOrphanedMembers,
    })),
    totalTerminatedPlans,
    totalAffectedCarriers: affectedCarriers.size,
    totalOrphanedMembers: totalOrphanedMembers > 0 ? totalOrphanedMembers : undefined,
  };
}

/**
 * Get detailed opportunity for a specific county
 */
export async function getOpportunityByCounty(
  state: string,
  county: string
): Promise<MarketOpportunity | null> {
  const opportunities = await detectMarketOpportunities([state]);
  return opportunities.find(
    (o) =>
      o.county.toLowerCase() === county.toLowerCase() &&
      o.state.toUpperCase() === state.toUpperCase()
  ) || null;
}

/**
 * Calculate opportunity score (0-100)
 * Now weighted by orphaned member count for better prioritization
 */
function calculateOpportunityScore(
  terminatedPlanCount: number,
  alternativePlanCount: number,
  premiumGap?: number,
  orphanedMembers?: number
): number {
  let score = 0;

  // Member count is now the primary factor (35 pts max)
  // More orphaned members = bigger opportunity
  if (orphanedMembers !== undefined) {
    if (orphanedMembers >= 5000) score += 35;
    else if (orphanedMembers >= 2000) score += 30;
    else if (orphanedMembers >= 1000) score += 25;
    else if (orphanedMembers >= 500) score += 20;
    else if (orphanedMembers >= 100) score += 15;
    else if (orphanedMembers >= 50) score += 10;
    else if (orphanedMembers > 0) score += 5;
  } else {
    // Fall back to plan count if no enrollment data (25 pts max)
    if (terminatedPlanCount >= 5) score += 25;
    else if (terminatedPlanCount >= 3) score += 20;
    else if (terminatedPlanCount >= 2) score += 15;
    else if (terminatedPlanCount >= 1) score += 10;
  }

  // Having alternatives means you can help (30 pts max)
  if (alternativePlanCount >= 10) score += 30;
  else if (alternativePlanCount >= 5) score += 25;
  else if (alternativePlanCount >= 3) score += 20;
  else if (alternativePlanCount >= 1) score += 15;
  else score += 5; // No alternatives = still opportunity but harder

  // Premium gap bonus (20 pts max)
  // If alternatives are cheaper, bigger opportunity to show value
  if (premiumGap !== undefined) {
    if (premiumGap > 50) score += 20;
    else if (premiumGap > 25) score += 15;
    else if (premiumGap > 0) score += 10;
    else if (premiumGap > -25) score += 5; // Even if slightly more expensive
  } else {
    score += 10; // Unknown premium gap, give moderate score
  }

  // Variety bonus (15 pts max)
  // More alternatives means more options to recommend
  if (alternativePlanCount >= 10) score += 15;
  else if (alternativePlanCount >= 5) score += 10;
  else if (alternativePlanCount >= 3) score += 5;

  return Math.min(score, 100);
}

/**
 * Group plans by carrier
 */
function groupPlansByCarrier(plans: RawMaPlan[]): AlternativeCarrier[] {
  const carrierMap = new Map<string, RawMaPlan[]>();

  for (const plan of plans) {
    const carrier = plan.organizationMarketingName;
    if (!carrierMap.has(carrier)) {
      carrierMap.set(carrier, []);
    }
    carrierMap.get(carrier)!.push(plan);
  }

  const carriers: AlternativeCarrier[] = [];

  for (const [carrier, carrierPlans] of carrierMap) {
    const starRatings = carrierPlans
      .map((p) => p.overallStarRating)
      .filter((r): r is number => r !== null);

    const premiums = carrierPlans
      .map((p) => (p.partCPremium || 0) + (p.partDTotalPremium || 0))
      .filter((p) => p > 0);

    const planTypes = [...new Set(carrierPlans.map((p) => p.planType))];

    carriers.push({
      carrier,
      planCount: carrierPlans.length,
      avgStarRating: starRatings.length > 0
        ? starRatings.reduce((a, b) => a + b, 0) / starRatings.length
        : null,
      avgPremium: premiums.length > 0
        ? premiums.reduce((a, b) => a + b, 0) / premiums.length
        : null,
      planTypes,
      plans: carrierPlans.slice(0, 5).map((p) => ({
        id: p.id,
        planName: p.planName,
        carrier: p.organizationMarketingName,
        planType: p.planType,
        premium: (p.partCPremium || 0) + (p.partDTotalPremium || 0),
        starRating: p.overallStarRating,
        moop: p.inNetworkMOOP,
      })),
    });
  }

  // Sort by plan count (most options first)
  return carriers.sort((a, b) => b.planCount - a.planCount);
}

/**
 * Group exiting carriers from terminated plans
 */
function groupExitingCarriers(
  terminated: TerminatedPlan[]
): { carrier: string; planCount: number }[] {
  const carrierCounts = new Map<string, number>();

  for (const plan of terminated) {
    const count = carrierCounts.get(plan.carrier) || 0;
    carrierCounts.set(plan.carrier, count + 1);
  }

  return Array.from(carrierCounts.entries())
    .map(([carrier, planCount]) => ({ carrier, planCount }))
    .sort((a, b) => b.planCount - a.planCount);
}

/**
 * Group exiting carriers with enrollment member counts
 * Aggregates member counts per carrier for terminated plans
 */
function groupExitingCarriersWithEnrollment(
  terminated: TerminatedPlan[]
): { carrier: string; planCount: number; estimatedMembers?: number }[] {
  const carrierData = new Map<
    string,
    { planCount: number; members: number; hasEnrollment: boolean }
  >();

  for (const plan of terminated) {
    const existing = carrierData.get(plan.carrier) || {
      planCount: 0,
      members: 0,
      hasEnrollment: false,
    };

    existing.planCount++;
    if (plan.estimatedMembers !== undefined) {
      existing.members += plan.estimatedMembers;
      existing.hasEnrollment = true;
    }

    carrierData.set(plan.carrier, existing);
  }

  return Array.from(carrierData.entries())
    .map(([carrier, data]) => ({
      carrier,
      planCount: data.planCount,
      estimatedMembers: data.hasEnrollment ? data.members : undefined,
    }))
    .sort((a, b) => {
      // Sort by members first if available, otherwise by plan count
      if (a.estimatedMembers !== undefined && b.estimatedMembers !== undefined) {
        return b.estimatedMembers - a.estimatedMembers;
      }
      if (a.estimatedMembers !== undefined) return -1;
      if (b.estimatedMembers !== undefined) return 1;
      return b.planCount - a.planCount;
    });
}

/**
 * Deduplicate terminated plans (same contract/plan can appear multiple times for different counties)
 */
function deduplicateTerminated(terminated: TerminatedPlan[]): TerminatedPlan[] {
  const seen = new Set<string>();
  return terminated.filter((t) => {
    const key = `${t.contractId}_${t.planId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Calculate average premium
 */
function calculateAvgPremium(premiums: (number | undefined)[]): number | undefined {
  const validPremiums = premiums.filter((p): p is number => p !== undefined && p > 0);
  if (validPremiums.length === 0) return undefined;
  return validPremiums.reduce((a, b) => a + b, 0) / validPremiums.length;
}
