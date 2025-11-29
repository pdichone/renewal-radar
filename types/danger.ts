export type DangerType =
  | "discontinued"           // Generic plan not found/discontinued
  | "premium_hike"           // Premium increased significantly
  | "county_exit"            // Carrier leaving county
  | "terminated"             // Plan terminated (from crosswalk) - ORPHANED
  | "crosswalked"            // Auto-enrolled in different plan
  | "service_area_reduction"; // Service area reduced

export type Severity = 1 | 2 | 3;

// Priority levels for broker outreach
export type Priority = 1 | 2 | 3 | 4 | 5;

export interface DangerFlagDisplay {
  id: string;
  clientId: string;
  clientName: string;
  dangerType: DangerType;
  severity: Severity;
  priority: Priority;
  description: string;
  carrier: string;
  planName: string;
  countyName: string;
  state: string;
  previousValue?: string;
  newValue?: string;
  percentChange?: number;
  crosswalkedTo?: string; // New plan name if crosswalked
  detectedAt: Date;
  isResolved: boolean;
}

export interface DangerSummary {
  totalClients: number;
  clientsAtRisk: number;
  byType: {
    discontinued: number;
    premiumHike: number;
    countyExit: number;
    terminated: number;
    crosswalked: number;
    serviceAreaReduction: number;
  };
  byCarrier: Record<string, number>;
  byState: Record<string, number>;
  bySeverity: {
    high: number;
    medium: number;
    low: number;
  };
  byPriority: {
    urgent: number;   // Priority 1
    high: number;     // Priority 2
    medium: number;   // Priority 3
    low: number;      // Priority 4
    skip: number;     // Priority 5
  };
}

// Danger type display info
export const DANGER_TYPE_INFO: Record<
  DangerType,
  { label: string; description: string; color: string }
> = {
  discontinued: {
    label: "Plan Discontinued",
    description: "This plan is no longer offered in 2026",
    color: "destructive",
  },
  premium_hike: {
    label: "Premium Increase",
    description: "Premium has increased significantly",
    color: "warning",
  },
  county_exit: {
    label: "County Exit",
    description: "Carrier is leaving this county",
    color: "destructive",
  },
  terminated: {
    label: "Plan Terminated",
    description: "Plan terminated with no successor. Client is orphaned and must choose a new plan.",
    color: "destructive",
  },
  crosswalked: {
    label: "Auto-Enrolled",
    description: "Client will be auto-enrolled in a different plan. Review if better options exist.",
    color: "warning",
  },
  service_area_reduction: {
    label: "Service Area Reduced",
    description: "Plan service area reduced. Client may lose coverage in their county.",
    color: "warning",
  },
};

// Priority display info for broker outreach
export const PRIORITY_INFO: Record<
  Priority,
  { label: string; description: string; color: string }
> = {
  1: {
    label: "URGENT",
    description: "Terminated - Client orphaned, must act immediately",
    color: "destructive",
  },
  2: {
    label: "HIGH",
    description: "Crosswalked - Auto-enrolled but may need better option",
    color: "warning",
  },
  3: {
    label: "MEDIUM",
    description: "Premium hike or service area reduction",
    color: "warning",
  },
  4: {
    label: "LOW",
    description: "Service area expansion - good news",
    color: "secondary",
  },
  5: {
    label: "SKIP",
    description: "Renewed with minor changes - passive renewal is fine",
    color: "secondary",
  },
};

// Severity display info
export const SEVERITY_INFO: Record<
  Severity,
  { label: string; color: string }
> = {
  1: { label: "Low", color: "secondary" },
  2: { label: "Medium", color: "warning" },
  3: { label: "High", color: "destructive" },
};

// Thresholds for danger detection
export const DANGER_THRESHOLDS = {
  PREMIUM_HIKE_PERCENT: 20,
  PREMIUM_HIKE_SEVERE: 35,
  PREMIUM_HIKE_MODERATE: 25,
};
