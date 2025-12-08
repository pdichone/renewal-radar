/**
 * Plan Recommendation Engine
 * Finds and ranks replacement plans for clients with at-risk plans
 */

import { loadMaPlans, loadAcaPlans } from "@/lib/data/loaders";
import type { RawMaPlan, RawAcaPlan } from "@/lib/data/types";
import type { Client } from "@/lib/supabase/client";
import type {
  RecommendedPlan,
  RecommendationResult,
  CurrentPlanInfo,
  PlanCategory,
  MatchScoreBreakdown,
  UrgencyLevel,
  CrosswalkInfo,
  CrosswalkDestinationPlan,
} from "@/types/recommendations";
import { lookupCrosswalkByName } from "@/lib/data/ma-crosswalk";
import { loadMaPlans as loadMaPlansForLookup } from "@/lib/data/loaders";

// Current plan year for recommendations
const CURRENT_YEAR = 2026;

/**
 * Normalize carrier name for comparison
 */
function normalizeCarrier(name: string): string {
  return name
    .toLowerCase()
    .replace(
      /\s+(of|the|health|healthcare|insurance|plan|plans|inc|llc|corp)\s*/gi,
      " "
    )
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

/**
 * Metal level ordering for ACA plans (higher index = better)
 */
const METAL_ORDER = ["Catastrophic", "Bronze", "Silver", "Gold", "Platinum"];

/**
 * Calculate match score for a Medicare Advantage plan
 */
function scoreMaPlan(
  candidate: RawMaPlan,
  currentPremium: number | null,
  currentCarrier: string | null,
  currentPlanType: string | null,
  currentStarRating: number | null,
  currentMoop: number | null
): { score: number; breakdown: MatchScoreBreakdown; reasons: string[] } {
  const breakdown: MatchScoreBreakdown = {
    premiumScore: 0,
    carrierScore: 0,
    planTypeScore: 0,
    qualityScore: 0,
    moopScore: 0,
    total: 0,
  };
  const reasons: string[] = [];

  // Calculate total premium (Part C + Part D)
  const candidatePremium =
    (candidate.partCPremium || 0) + (candidate.partDTotalPremium || 0);

  // 1. Premium similarity (30 points max)
  if (currentPremium !== null) {
    const premiumDiff = Math.abs(candidatePremium - currentPremium);
    if (premiumDiff <= 25) {
      breakdown.premiumScore = 30;
      reasons.push("Premium within $25/mo of current");
    } else if (premiumDiff <= 50) {
      breakdown.premiumScore = 25;
      reasons.push("Premium within $50/mo of current");
    } else if (premiumDiff <= 100) {
      breakdown.premiumScore = 15;
      reasons.push("Premium within $100/mo of current");
    } else if (premiumDiff <= 150) {
      breakdown.premiumScore = 8;
    }
  } else {
    // No current premium to compare - give partial score if affordable
    if (candidatePremium <= 50) {
      breakdown.premiumScore = 20;
      reasons.push("Low premium plan");
    } else if (candidatePremium <= 100) {
      breakdown.premiumScore = 15;
    }
  }

  // BONUS: $0 premium plans (+15 pts) - Medicare seniors love this!
  if (candidatePremium === 0) {
    breakdown.premiumScore += 15;
    reasons.push("$0 premium plan!");
  }

  // 2. Same carrier (15 points)
  if (currentCarrier) {
    const currentCarrierNorm = normalizeCarrier(currentCarrier);
    const candidateCarrierNorm = normalizeCarrier(
      candidate.organizationMarketingName
    );
    if (currentCarrierNorm === candidateCarrierNorm) {
      breakdown.carrierScore = 15;
      reasons.push("Same carrier - easier transition");
    } else if (
      currentCarrierNorm.includes(candidateCarrierNorm) ||
      candidateCarrierNorm.includes(currentCarrierNorm)
    ) {
      breakdown.carrierScore = 10;
      reasons.push("Related carrier organization");
    }
  }

  // 3. Plan type match - HMO, PPO, etc. (25 points)
  if (currentPlanType) {
    const currentTypeNorm = currentPlanType.toUpperCase().replace(/-/g, "");
    const candidateTypeNorm = candidate.planType.toUpperCase().replace(/-/g, "");
    if (currentTypeNorm === candidateTypeNorm) {
      breakdown.planTypeScore = 25;
      reasons.push(`Same plan type (${candidate.planType})`);
    } else if (
      (currentTypeNorm.includes("HMO") && candidateTypeNorm.includes("HMO")) ||
      (currentTypeNorm.includes("PPO") && candidateTypeNorm.includes("PPO"))
    ) {
      breakdown.planTypeScore = 15;
      reasons.push(`Similar plan type (${candidate.planType})`);
    }
  } else {
    // No current plan type - give partial score for popular types
    if (["HMO", "PPO", "HMO-POS"].includes(candidate.planType)) {
      breakdown.planTypeScore = 10;
    }
  }

  // 4. Star rating (20 points)
  const candidateRating = candidate.overallStarRating || 0;
  if (currentStarRating !== null && currentStarRating > 0) {
    if (candidateRating >= currentStarRating) {
      breakdown.qualityScore = 20;
      if (candidateRating > currentStarRating) {
        reasons.push(`Higher star rating (${candidateRating}★ vs ${currentStarRating}★)`);
      } else {
        reasons.push(`Same star rating (${candidateRating}★)`);
      }
    } else if (candidateRating >= currentStarRating - 0.5) {
      breakdown.qualityScore = 12;
      reasons.push(`Similar star rating (${candidateRating}★)`);
    } else if (candidateRating >= 3.5) {
      breakdown.qualityScore = 8;
    }
  } else {
    // No current rating - score based on absolute rating
    if (candidateRating >= 4.5) {
      breakdown.qualityScore = 20;
      reasons.push(`Excellent star rating (${candidateRating}★)`);
    } else if (candidateRating >= 4.0) {
      breakdown.qualityScore = 15;
      reasons.push(`Good star rating (${candidateRating}★)`);
    } else if (candidateRating >= 3.5) {
      breakdown.qualityScore = 10;
    }
  }

  // BONUS: 5-Star plans (+10 pts) - Allow year-round enrollment
  if (candidateRating >= 5) {
    breakdown.qualityScore += 10;
    reasons.push("5-star plan - year-round enrollment available");
  }

  // BONUS: SNP plans (+5 pts) for eligible clients
  if (candidate.isSNP) {
    breakdown.planTypeScore += 5;
    if (candidate.snpType) {
      reasons.push(`Special Needs Plan (${candidate.snpType})`);
    } else {
      reasons.push("Special Needs Plan available");
    }
  }

  // 5. MOOP comparison (10 points)
  const candidateMoop = candidate.inNetworkMOOP;
  if (currentMoop !== null && currentMoop > 0 && candidateMoop !== null) {
    if (candidateMoop <= currentMoop) {
      breakdown.moopScore = 10;
      if (candidateMoop < currentMoop) {
        reasons.push(`Lower out-of-pocket max ($${candidateMoop.toLocaleString()})`);
      }
    } else if (candidateMoop <= currentMoop * 1.2) {
      breakdown.moopScore = 5;
    }
  } else if (candidateMoop !== null && candidateMoop <= 5000) {
    breakdown.moopScore = 8;
    reasons.push(`Low out-of-pocket max ($${candidateMoop.toLocaleString()})`);
  } else if (candidateMoop !== null && candidateMoop <= 7550) {
    breakdown.moopScore = 5;
  }

  // Calculate total
  breakdown.total =
    breakdown.premiumScore +
    breakdown.carrierScore +
    breakdown.planTypeScore +
    breakdown.qualityScore +
    breakdown.moopScore;

  return { score: Math.min(breakdown.total, 100), breakdown, reasons };
}

/**
 * Calculate match score for an ACA plan
 */
function scoreAcaPlan(
  candidate: RawAcaPlan,
  currentPremium: number | null,
  currentCarrier: string | null,
  currentPlanType: string | null,
  currentMetalLevel: string | null
): { score: number; breakdown: MatchScoreBreakdown; reasons: string[] } {
  const breakdown: MatchScoreBreakdown = {
    premiumScore: 0,
    carrierScore: 0,
    planTypeScore: 0,
    qualityScore: 0,
    moopScore: 0,
    total: 0,
  };
  const reasons: string[] = [];

  const candidatePremium = candidate.monthlyPremium || 0;

  // 1. Premium similarity (30 points max)
  if (currentPremium !== null) {
    const premiumDiff = Math.abs(candidatePremium - currentPremium);
    if (premiumDiff <= 25) {
      breakdown.premiumScore = 30;
      reasons.push("Premium within $25/mo of current");
    } else if (premiumDiff <= 50) {
      breakdown.premiumScore = 25;
      reasons.push("Premium within $50/mo of current");
    } else if (premiumDiff <= 100) {
      breakdown.premiumScore = 15;
      reasons.push("Premium within $100/mo of current");
    } else if (premiumDiff <= 150) {
      breakdown.premiumScore = 8;
    }
  } else {
    if (candidatePremium > 0 && candidatePremium <= 300) {
      breakdown.premiumScore = 15;
    }
  }

  // 2. Same carrier (15 points)
  if (currentCarrier) {
    const currentCarrierNorm = normalizeCarrier(currentCarrier);
    const candidateCarrierNorm = normalizeCarrier(candidate.issuerName);
    if (currentCarrierNorm === candidateCarrierNorm) {
      breakdown.carrierScore = 15;
      reasons.push("Same carrier - easier transition");
    } else if (
      currentCarrierNorm.includes(candidateCarrierNorm) ||
      candidateCarrierNorm.includes(currentCarrierNorm)
    ) {
      breakdown.carrierScore = 10;
      reasons.push("Related carrier organization");
    }
  }

  // 3. Plan type match - HMO, PPO, etc. (25 points)
  if (currentPlanType) {
    const currentTypeNorm = currentPlanType.toUpperCase();
    const candidateTypeNorm = candidate.planType.toUpperCase();
    if (currentTypeNorm === candidateTypeNorm) {
      breakdown.planTypeScore = 25;
      reasons.push(`Same plan type (${candidate.planType})`);
    } else if (
      (currentTypeNorm.includes("HMO") && candidateTypeNorm.includes("HMO")) ||
      (currentTypeNorm.includes("PPO") && candidateTypeNorm.includes("PPO"))
    ) {
      breakdown.planTypeScore = 15;
    }
  } else {
    if (["HMO", "PPO", "EPO"].includes(candidate.planType)) {
      breakdown.planTypeScore = 10;
    }
  }

  // 4. Metal level (20 points) - same or better
  const candidateMetalIdx = METAL_ORDER.indexOf(candidate.metalLevel);
  if (currentMetalLevel) {
    const currentMetalIdx = METAL_ORDER.indexOf(currentMetalLevel);
    if (currentMetalIdx >= 0 && candidateMetalIdx >= 0) {
      if (candidateMetalIdx >= currentMetalIdx) {
        breakdown.qualityScore = 20;
        if (candidateMetalIdx > currentMetalIdx) {
          reasons.push(`Higher metal level (${candidate.metalLevel} vs ${currentMetalLevel})`);
        } else {
          reasons.push(`Same metal level (${candidate.metalLevel})`);
        }
      } else if (candidateMetalIdx === currentMetalIdx - 1) {
        breakdown.qualityScore = 10;
        reasons.push(`Similar coverage (${candidate.metalLevel})`);
      }
    }
  } else {
    // No current metal level - score based on level
    if (candidateMetalIdx >= 2) {
      // Silver or better
      breakdown.qualityScore = 15;
      reasons.push(`${candidate.metalLevel} level plan`);
    } else if (candidateMetalIdx >= 1) {
      breakdown.qualityScore = 10;
    }
  }

  // 5. ACA plans don't have individual MOOP in our data, skip this
  breakdown.moopScore = 0;

  // Calculate total
  breakdown.total =
    breakdown.premiumScore +
    breakdown.carrierScore +
    breakdown.planTypeScore +
    breakdown.qualityScore +
    breakdown.moopScore;

  return { score: Math.min(breakdown.total, 100), breakdown, reasons };
}

/**
 * Determine plan category from client data
 */
function determinePlanCategory(client: Client): PlanCategory {
  // Check explicit plan_category field first
  if (client.plan_category === "Medicare") {
    return "MA";
  }
  if (client.plan_category === "ACA") {
    return "ACA";
  }

  // Try to infer from DOB (65+ = likely Medicare)
  if (client.dob) {
    const birthDate = new Date(client.dob);
    const today = new Date();
    const age = Math.floor(
      (today.getTime() - birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
    );
    if (age >= 65) {
      return "MA";
    }
  }

  // Try to infer from carrier name
  const carrierLower = client.carrier?.toLowerCase() || "";
  if (
    carrierLower.includes("medicare") ||
    carrierLower.includes("advantage") ||
    carrierLower.includes("aarp")
  ) {
    return "MA";
  }

  // Default to ACA for under 65
  return "ACA";
}

/**
 * Find replacement plans for a client
 */
export async function findReplacementPlans(
  client: Client,
  currentPlanInfo?: CurrentPlanInfo | null
): Promise<RecommendationResult> {
  const planCategory = determinePlanCategory(client);
  const state = client.state?.toUpperCase() || "WA";
  const countyName = client.county_name?.toLowerCase() || "";

  // Build current plan info from client if not provided
  const currentPlan: CurrentPlanInfo = currentPlanInfo || {
    name: client.plan_name || "Unknown Plan",
    carrier: client.carrier || "Unknown Carrier",
    premium: client.current_premium,
  };

  const searchCriteria = {
    county: client.county_name || "Unknown",
    state,
    planCategory,
    targetPremium: currentPlan.premium,
  };

  let recommendations: RecommendedPlan[] = [];
  let totalPlansEvaluated = 0;

  if (planCategory === "MA") {
    // Load Medicare Advantage plans
    const maPlans = await loadMaPlans(state, CURRENT_YEAR);
    totalPlansEvaluated = maPlans.length;

    // Filter by county
    const countyPlans = maPlans.filter((plan) => {
      const planCounty = plan.countyName?.toLowerCase() || "";
      return (
        planCounty === countyName ||
        planCounty.includes(countyName) ||
        countyName.includes(planCounty)
      );
    });

    // Score and rank plans
    const scoredPlans = countyPlans
      .filter((plan) => plan.status === "active" && !plan.isSanctioned)
      .map((plan) => {
        const { score, reasons } = scoreMaPlan(
          plan,
          currentPlan.premium,
          currentPlan.carrier,
          currentPlan.planType || null,
          currentPlan.starRating || null,
          currentPlan.moop || null
        );

        const candidatePremium =
          (plan.partCPremium || 0) + (plan.partDTotalPremium || 0);
        const premiumDiff = currentPlan.premium
          ? candidatePremium - currentPlan.premium
          : 0;

        return {
          id: plan.id,
          planName: plan.planName,
          carrier: plan.organizationMarketingName,
          premium: candidatePremium,
          deductible: null, // Not available in landscape data
          moop: plan.inNetworkMOOP,
          planType: plan.planType,
          planCategory: "MA" as PlanCategory,
          starRating: plan.overallStarRating,
          partCPremium: plan.partCPremium,
          partDPremium: plan.partDTotalPremium,
          isSNP: plan.isSNP,
          snpType: plan.snpType,
          matchScore: score,
          premiumDiff,
          matchReasons: reasons,
          // NEW: Enhanced broker features
          isZeroPremium: candidatePremium === 0,
          is5Star: (plan.overallStarRating || 0) >= 5,
          betterThanCrosswalk: false, // Will be set by API after crosswalk lookup
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore);

    // Deduplicate by plan name + carrier (same plan can appear multiple times in data)
    const seen = new Set<string>();
    const uniquePlans = scoredPlans.filter((plan) => {
      const key = `${plan.planName.toLowerCase()}|${plan.carrier.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    recommendations = uniquePlans.slice(0, 3);
  } else {
    // Load ACA plans
    const acaPlans = await loadAcaPlans(state, 2025); // ACA data is 2025
    totalPlansEvaluated = acaPlans.length;

    // For ACA, county filtering is more complex (service areas)
    // For now, include all plans in the state and score them
    const scoredPlans = acaPlans
      .filter((plan) => plan.status === "active")
      .map((plan) => {
        const { score, reasons } = scoreAcaPlan(
          plan,
          currentPlan.premium,
          currentPlan.carrier,
          currentPlan.planType || null,
          currentPlan.metalLevel || null
        );

        const premiumDiff = currentPlan.premium
          ? (plan.monthlyPremium || 0) - currentPlan.premium
          : 0;

        return {
          id: plan.id,
          planName: plan.planMarketingName || plan.planName,
          carrier: plan.issuerName,
          premium: plan.monthlyPremium,
          deductible: null,
          moop: null,
          planType: plan.planType,
          planCategory: "ACA" as PlanCategory,
          metalLevel: plan.metalLevel,
          matchScore: score,
          premiumDiff,
          matchReasons: reasons,
          // NEW: Enhanced broker features (ACA doesn't have $0 or 5-star like MA)
          isZeroPremium: false,
          is5Star: false,
          betterThanCrosswalk: false, // Will be set by API after crosswalk lookup
        };
      })
      .sort((a, b) => b.matchScore - a.matchScore);

    // Deduplicate by plan name + carrier (same plan can appear multiple times in data)
    const seenAca = new Set<string>();
    const uniqueAcaPlans = scoredPlans.filter((plan) => {
      const key = `${plan.planName.toLowerCase()}|${plan.carrier.toLowerCase()}`;
      if (seenAca.has(key)) return false;
      seenAca.add(key);
      return true;
    });

    recommendations = uniqueAcaPlans.slice(0, 3);
  }

  // Calculate urgency and AEP info
  const daysUntilAepEnd = calculateDaysUntilAepEnd();
  const urgencyLevel = determineUrgencyLevel(null, daysUntilAepEnd); // Danger type will be set by API

  return {
    clientId: client.id,
    clientName: client.name,
    currentPlan,
    recommendations,
    searchCriteria,
    generatedAt: new Date().toISOString(),
    totalPlansEvaluated,
    // NEW: Broker insights (basic - API will enhance with crosswalk)
    talkingPoints: generateTalkingPoints(currentPlan, recommendations[0] || null),
    urgencyLevel,
    daysUntilAepEnd,
  };
}

/**
 * Get match quality label based on score
 */
export function getMatchQuality(score: number): {
  label: string;
  color: string;
} {
  if (score >= 80) return { label: "Excellent Match", color: "green" };
  if (score >= 60) return { label: "Good Match", color: "blue" };
  if (score >= 40) return { label: "Fair Match", color: "yellow" };
  return { label: "Limited Match", color: "gray" };
}

/**
 * Format premium difference for display
 */
export function formatPremiumDiff(diff: number): string {
  if (diff === 0) return "Same price";
  if (diff < 0) return `Saves $${Math.abs(diff).toFixed(0)}/mo`;
  return `+$${diff.toFixed(0)}/mo`;
}

/**
 * Calculate days until Annual Enrollment Period ends (December 7)
 * AEP runs October 15 - December 7
 */
export function calculateDaysUntilAepEnd(): number {
  const now = new Date();
  const currentYear = now.getFullYear();

  // AEP end date is December 7
  let aepEnd = new Date(currentYear, 11, 7); // December 7

  // If we're past December 7, use next year
  if (now > aepEnd) {
    aepEnd = new Date(currentYear + 1, 11, 7);
  }

  const diffTime = aepEnd.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  return Math.max(0, diffDays);
}

/**
 * Determine urgency level based on danger type and days until AEP
 */
export function determineUrgencyLevel(
  dangerType: string | null | undefined,
  daysUntilAep: number
): UrgencyLevel {
  // Terminated plans are always critical
  if (dangerType === "terminated") {
    return "critical";
  }

  // Crosswalked with few days left = high urgency
  if (dangerType === "crosswalked") {
    if (daysUntilAep <= 14) return "high";
    if (daysUntilAep <= 30) return "medium";
    return "medium"; // Still need action
  }

  // Service area reduction
  if (dangerType === "service_area_reduction") {
    if (daysUntilAep <= 14) return "high";
    return "medium";
  }

  // Time-based urgency for other types
  if (daysUntilAep <= 7) return "critical";
  if (daysUntilAep <= 14) return "high";
  if (daysUntilAep <= 30) return "medium";

  return "low";
}

/**
 * Generate broker talking points based on recommendation comparison
 */
export function generateTalkingPoints(
  currentPlan: CurrentPlanInfo,
  recommendation: RecommendedPlan | null,
  crosswalkDestination?: CrosswalkDestinationPlan | null,
  dangerType?: string
): string[] {
  const points: string[] = [];

  if (!recommendation) {
    return ["No alternative plans found in client's county"];
  }

  // Premium savings
  if (recommendation.premiumDiff < 0) {
    points.push(
      `Save $${Math.abs(recommendation.premiumDiff).toFixed(0)}/mo with this plan`
    );
  } else if (recommendation.premiumDiff === 0) {
    points.push("Same monthly premium as current plan");
  }

  // $0 premium highlight
  if (recommendation.isZeroPremium) {
    points.push("$0 monthly premium - no cost to the client!");
  }

  // 5-star plan benefit
  if (recommendation.is5Star) {
    points.push("5-star plan allows enrollment any time of year");
  }

  // Star rating improvement
  if (
    recommendation.starRating &&
    currentPlan.starRating &&
    recommendation.starRating > currentPlan.starRating
  ) {
    points.push(
      `Higher quality: ${recommendation.starRating}★ vs current ${currentPlan.starRating}★`
    );
  } else if (recommendation.starRating && recommendation.starRating >= 4) {
    points.push(`Highly rated plan (${recommendation.starRating}★)`);
  }

  // Better than auto-enrollment
  if (crosswalkDestination && recommendation.betterThanCrosswalk) {
    points.push("Better option than what CMS will auto-enroll them in");

    // Show specific improvements over crosswalk
    if (
      recommendation.comparisonToAuto &&
      recommendation.comparisonToAuto.premiumDiff < 0
    ) {
      points.push(
        `Saves $${Math.abs(
          recommendation.comparisonToAuto.premiumDiff
        ).toFixed(0)}/mo vs auto-enrollment`
      );
    }
  }

  // Same carrier (easier transition)
  if (
    currentPlan.carrier &&
    recommendation.carrier.toLowerCase().includes(
      currentPlan.carrier.toLowerCase().split(" ")[0]
    )
  ) {
    points.push("Same carrier - familiar network and easier transition");
  }

  // MOOP advantage
  if (
    recommendation.moop &&
    currentPlan.moop &&
    recommendation.moop < currentPlan.moop
  ) {
    points.push(
      `Lower out-of-pocket max ($${recommendation.moop.toLocaleString()} vs $${currentPlan.moop.toLocaleString()})`
    );
  }

  // Urgency based on danger type
  if (dangerType === "terminated") {
    points.push("⚠️ Client's current plan has no successor - action required");
  }

  // Limit to 5 most important points
  return points.slice(0, 5);
}

/**
 * Find a plan by contract and plan ID for crosswalk lookup
 */
export async function findPlanByContract(
  contractId: string | null,
  planId: string | null,
  state: string
): Promise<RawMaPlan | null> {
  if (!contractId || !planId) return null;

  try {
    const plans = await loadMaPlansForLookup(state, CURRENT_YEAR);
    return (
      plans.find(
        (p) => p.contractId === contractId && p.planId === planId
      ) || null
    );
  } catch (error) {
    console.warn("Error finding plan by contract:", error);
    return null;
  }
}
