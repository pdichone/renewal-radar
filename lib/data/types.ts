/**
 * Type definitions for RenewalRadar static plan data
 * Supports both ACA (Marketplace) and Medicare Advantage plans
 */

// Plan type discriminator
export type PlanType = "ACA" | "MA";

// Status types
export type PlanStatus = "active" | "discontinued" | "sanctioned" | "suspended";
export type CrosswalkStatus = "continuing" | "crosswalked" | "terminated" | "consolidated";

// ACA-specific data (Under 65 Marketplace plans)
export interface AcaPlanData {
  metalLevel: "Bronze" | "Silver" | "Gold" | "Platinum" | "Catastrophic" | string;
  hiosPlanId: string;
  issuerId: string;
  planType: "HMO" | "PPO" | "EPO" | "POS" | string;
  serviceAreaIds?: string[];
}

// Medicare Advantage specific data (65+ plans)
export interface MaPlanData {
  contractId: string;
  planId: string;
  segmentId?: string;
  partCPremium: number | null;
  partDBasicPremium: number | null;
  partDTotalPremium: number | null;
  starRating: number | null;
  partCStarRating: number | null;
  partDStarRating: number | null;
  planType: "HMO" | "HMO-POS" | "PPO" | "PFFS" | "MSA" | "PDP" | string;
  isSNP: boolean;
  snpType?: "D-SNP" | "C-SNP" | "I-SNP" | string;
  inNetworkMOOP: number | null;
  countyName?: string;
}

// Unified plan interface for display
export interface UnifiedPlan {
  id: string;
  planName: string;
  planType: PlanType;
  carrier: string;
  premium: number | null;
  status: PlanStatus;
  state: string;
  planYear: number;

  // Year-over-year comparison
  previousYearPremium?: number;
  premiumChangePercent?: number;

  // Type-specific data
  acaData?: AcaPlanData;
  maData?: MaPlanData;
}

// Raw ACA plan from JSON (before normalization)
export interface RawAcaPlan {
  id: string;
  standardComponentId: string;
  hiosPlanId: string;
  planName: string;
  planMarketingName?: string;
  planType: string;
  metalLevel: string;
  issuerId: string;
  issuerName: string;
  monthlyPremium: number | null;
  ratingAreaPremiums?: Record<string, number>;
  status: PlanStatus;
  planYear: number;
  serviceAreaIds?: string[];
  previousYearPremium?: number;
  premiumChangePercent?: number;
}

// Raw MA plan from JSON (before normalization)
export interface RawMaPlan {
  id: string;
  contractId: string;
  planId: string;
  segmentId?: string;
  planName: string;
  organizationMarketingName: string;
  parentOrganizationName?: string;
  contractName?: string;
  planType: string;
  contractCategoryType?: string;
  partCPremium: number | null;
  partDBasicPremium: number | null;
  partDSupplementalPremium?: number | null;
  partDTotalPremium: number | null;
  monthlyConsolidatedPremium: number | null;
  overallStarRating: number | null;
  partCStarRating: number | null;
  partDStarRating: number | null;
  state: string;
  countyName: string;
  isSanctioned: boolean;
  isSNP: boolean;
  snpType?: string;
  inNetworkMOOP: number | null;
  status: PlanStatus;
  planYear: number;
  previousYearPremium?: number;
  premiumChangePercent?: number;
}

// Service area for ACA plans
export interface AcaServiceArea {
  serviceAreaId: string;
  issuerId: string;
  state: string;
  counties: {
    fips: string;
    name: string;
  }[];
}

// Crosswalk entry for plan transitions between years
export interface CrosswalkEntry {
  previousPlanId: string;
  previousPlanName: string;
  previousCarrier?: string;
  currentPlanId: string | null; // null = terminated
  currentPlanName: string | null;
  currentCarrier?: string;
  status: CrosswalkStatus;
  reason?: string;
  previousPremium?: number;
  currentPremium?: number;
  premiumChange?: number;
  premiumChangePercent?: number;
}

// Crosswalk file structure
export interface PlanCrosswalk {
  planType: PlanType;
  fromYear: number;
  toYear: number;
  generatedAt: string;
  entries: CrosswalkEntry[];
}

// Metadata for available data
export interface DataMetadata {
  lastUpdated: string;
  dataVersion: string;
  aca: {
    states: string[];
    years: number[];
    hasCrosswalk: boolean;
    crosswalkYears?: { from: number; to: number }[];
  };
  ma: {
    states: string[];
    years: number[];
    hasCrosswalk: boolean;
    crosswalkYears?: { from: number; to: number }[];
  };
}

// Query options for plan loading
export interface PlanQueryOptions {
  state?: string;
  year?: number;
  planTypes?: PlanType[];
  carrier?: string;
  status?: PlanStatus;
  search?: string;
  limit?: number;
  offset?: number;
}

// Statistics summary
export interface PlanStats {
  total: number;
  byType: {
    ACA: number;
    MA: number;
  };
  byStatus: {
    active: number;
    discontinued: number;
    sanctioned: number;
  };
  byState: Record<string, number>;
  byCarrier: Record<string, number>;
  averagePremium: number | null;
  premiumRange: {
    min: number | null;
    max: number | null;
  };
}
