/**
 * Type definitions for Plan Recommendation Engine
 */

export type PlanCategory = "ACA" | "MA";
export type UrgencyLevel = "critical" | "high" | "medium" | "low";

export interface RecommendedPlan {
  id: string;
  planName: string;
  carrier: string;
  premium: number | null;
  deductible: number | null;
  moop: number | null;
  planType: string; // HMO, PPO, etc.
  planCategory: PlanCategory;
  // ACA-specific
  metalLevel?: string;
  // MA-specific
  starRating?: number | null;
  partCPremium?: number | null;
  partDPremium?: number | null;
  isSNP?: boolean;
  snpType?: string;
  // Scoring
  matchScore: number; // 0-100
  premiumDiff: number; // Positive = costs more, negative = saves money
  matchReasons: string[]; // Why this plan matched
  // NEW: Enhanced broker features
  isZeroPremium: boolean;
  is5Star: boolean;
  betterThanCrosswalk: boolean;
  comparisonToAuto?: {
    premiumDiff: number;
    ratingDiff: number;
    moopDiff: number;
  };
}

export interface CurrentPlanInfo {
  name: string;
  carrier: string;
  premium: number | null;
  planType?: string;
  metalLevel?: string;
  starRating?: number | null;
  moop?: number | null;
}

export interface SearchCriteria {
  county: string;
  state: string;
  planCategory: PlanCategory;
  targetPremium: number | null;
}

// Crosswalk destination plan info
export interface CrosswalkDestinationPlan {
  name: string;
  carrier: string;
  premium: number | null;
  starRating: number | null;
  planType: string;
  moop: number | null;
}

// Crosswalk context for the client's current plan
export interface CrosswalkInfo {
  status: "terminated" | "crosswalked" | "service_area_reduction" | "service_area_expansion" | "renewed";
  destinationPlan?: CrosswalkDestinationPlan;
}

export interface RecommendationResult {
  clientId: string;
  clientName: string;
  currentPlan: CurrentPlanInfo;
  recommendations: RecommendedPlan[];
  searchCriteria: SearchCriteria;
  generatedAt: string;
  totalPlansEvaluated: number;
  // NEW: Crosswalk context
  crosswalkInfo?: CrosswalkInfo;
  // NEW: Broker insights
  talkingPoints: string[];
  urgencyLevel: UrgencyLevel;
  daysUntilAepEnd: number;
  // AI enhancement
  aiSummary?: string;
  aiEnabled?: boolean;
}

export interface RecommendationError {
  error: string;
  details?: string;
}

// Match score breakdown for transparency
export interface MatchScoreBreakdown {
  premiumScore: number; // 0-30
  carrierScore: number; // 0-15
  planTypeScore: number; // 0-25
  qualityScore: number; // 0-20 (metal level or star rating)
  moopScore: number; // 0-10
  total: number; // 0-100
}
