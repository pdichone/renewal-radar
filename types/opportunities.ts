/**
 * Type definitions for Market Opportunities (Orphaned Client Leads)
 */

export interface TerminatedPlan {
  contractId: string;
  planId: string;
  carrier: string;
  planName: string;
  planType: string;
  previousPremium?: number;
  crosswalkStatus: "terminated" | "crosswalked" | "service_area_reduction";
  estimatedMembers?: number; // From CMS CPSC enrollment data
}

export interface AlternativeCarrier {
  carrier: string;
  planCount: number;
  avgStarRating: number | null;
  avgPremium: number | null;
  planTypes: string[];
  plans: AlternativePlan[];
}

export interface AlternativePlan {
  id: string;
  planName: string;
  carrier: string;
  planType: string;
  premium: number | null;
  starRating: number | null;
  moop: number | null;
}

export interface ExitingCarrier {
  carrier: string;
  planCount: number;
  estimatedMembers?: number; // From CMS enrollment data
}

export interface MarketOpportunity {
  id: string;
  county: string;
  countyFips?: string;
  state: string;
  opportunityScore: number; // 0-100

  // Exiting carriers/plans
  terminatedPlans: TerminatedPlan[];
  exitingCarriers: ExitingCarrier[];

  // Available alternatives
  alternativeCarriers: AlternativeCarrier[];

  // Aggregates
  totalTerminatedPlans: number;
  totalAlternativePlans: number;
  estimatedOrphanedMembers?: number; // From CMS enrollment data

  // Premium analysis
  avgTerminatedPremium?: number;
  avgAlternativePremium?: number;
  premiumSavingsOpportunity?: number;

  // ZIP targeting data
  topZips?: ZipTarget[];

  detectedAt: string;
}

export interface OpportunitySummary {
  totalOpportunities: number;
  byState: Record<string, number>;
  hotCounties: {
    county: string;
    state: string;
    score: number;
    terminatedPlans: number;
    estimatedOrphanedMembers?: number;
  }[];
  totalTerminatedPlans: number;
  totalAffectedCarriers: number;
  totalOrphanedMembers?: number; // Sum across all opportunities
}

export type OpportunityLevel = "hot" | "warm" | "moderate" | "low";

export function getOpportunityLevel(score: number): OpportunityLevel {
  if (score >= 70) return "hot";
  if (score >= 50) return "warm";
  if (score >= 30) return "moderate";
  return "low";
}

export interface MailerTemplate {
  subject: string;
  headline: string;
  body: string;
  callToAction: string;
  variables: {
    county: string;
    state: string;
    carrierName: string;
    terminatedPlanCount: number;
    alternativePlanCount: number;
    estimatedOrphanedMembers?: number; // For personalized messaging
  };
}

export interface AdCopyTemplate {
  platform: "facebook" | "google" | "generic";
  headline: string;
  primaryText: string;
  description?: string;
  callToAction: string;
}

export interface TalkingPoint {
  topic: string;
  point: string;
  context?: string;
}

// ZIP Targeting Types
export interface ZipTarget {
  zip: string;
  city: string;
  estimatedEnrollment: number;
  residentialRatio: number;
}

export interface CountyZipTargeting {
  countyFips: string;
  county: string;
  state: string;
  totalEnrollment: number;
  topZips: ZipTarget[];
}
