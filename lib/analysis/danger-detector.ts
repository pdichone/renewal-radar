import { getDb, TABLES, type Client, type NewDangerFlag } from "@/lib/db";
import { DANGER_THRESHOLDS, type DangerType, type Severity, type Priority } from "@/types/danger";
import { getAllPlans, type UnifiedPlan, type PlanType } from "@/lib/data";
import {
  matchPlanWithAI,
  suggestReplacements,
  generateRiskSummary,
  isAIEnabled,
} from "@/lib/ai/claude";
import {
  lookupCrosswalkByName,
  type MACrosswalkEntry,
} from "@/lib/data/ma-crosswalk";
import { getCurrentDataVersion, getStaleClientIds } from "@/lib/data/version";

interface DangerResult {
  type: DangerType;
  severity: Severity;
  priority: Priority;
  description: string;
  previousValue?: string;
  newValue?: string;
  percentChange?: number;
  crosswalkedTo?: string; // New plan name if crosswalked
  // AI-enhanced fields
  aiMatchConfidence?: number;
  aiMatchReasoning?: string;
  aiSuggestions?: Array<{
    planId: string;
    planName: string;
    carrier: string;
    premium: number | null;
    reason: string;
  }>;
  aiSummary?: string;
}

// Normalize carrier name for comparison (lowercase, remove common words)
function normalizeCarrierName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+(of|the|health|healthcare|insurance|plan|plans)\s+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Check if two carrier names likely refer to the same issuer
function carriersMatch(carrier1: string, carrier2: string): boolean {
  const norm1 = normalizeCarrierName(carrier1);
  const norm2 = normalizeCarrierName(carrier2);

  // Exact match after normalization
  if (norm1 === norm2) return true;

  // Check if one contains the other
  if (norm1.includes(norm2) || norm2.includes(norm1)) return true;

  // Check first word match (e.g., "Kaiser" matches "Kaiser Permanente")
  const first1 = norm1.split(" ")[0];
  const first2 = norm2.split(" ")[0];
  if (first1.length > 3 && first1 === first2) return true;

  return false;
}

// Cache for plans to avoid repeated loading
let plansCache: Map<string, UnifiedPlan[]> = new Map();

// Load plans for a state (with caching)
async function loadPlansForState(state: string): Promise<UnifiedPlan[]> {
  const cacheKey = state.toUpperCase();
  if (plansCache.has(cacheKey)) {
    return plansCache.get(cacheKey)!;
  }

  const plans = await getAllPlans({ state, planTypes: ["ACA", "MA"] });
  plansCache.set(cacheKey, plans);
  return plans;
}

// Clear the plans cache (useful for testing)
export function clearPlansCache(): void {
  plansCache.clear();
}

// Find the best matching plan by name, carrier, or plan ID
// Uses real CMS JSON data instead of database
async function findMatchingPlanFromJSON(
  planName: string,
  carrier: string,
  state: string,
  planId?: string | null
): Promise<UnifiedPlan | null> {
  const plans = await loadPlansForState(state);

  if (plans.length === 0) {
    return null;
  }

  // Normalize for comparison
  const normalizeName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const targetName = normalizeName(planName);
  const targetCarrier = normalizeName(carrier);

  // First try exact plan ID match if provided
  if (planId) {
    const idMatch = plans.find(
      (p) => p.id === planId ||
             p.acaData?.hiosPlanId === planId ||
             (p.maData && `${p.maData.contractId}_${p.maData.planId}_${p.maData.segmentId}` === planId)
    );
    if (idMatch) return idMatch;
  }

  // Try exact name + carrier match
  let match = plans.find(
    (p) =>
      normalizeName(p.planName) === targetName &&
      carriersMatch(p.carrier, carrier)
  );
  if (match) return match;

  // Try partial name match with carrier
  match = plans.find(
    (p) =>
      normalizeName(p.planName).includes(targetName) &&
      carriersMatch(p.carrier, carrier)
  );
  if (match) return match;

  // Try carrier match with similar name (word matching)
  const carrierMatches = plans.filter((p) => carriersMatch(p.carrier, carrier));
  if (carrierMatches.length > 0) {
    // Score by name similarity
    const targetWords = planName.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const scored = carrierMatches.map((p) => {
      const pNameLower = p.planName.toLowerCase();
      let score = 0;
      for (const word of targetWords) {
        if (pNameLower.includes(word)) score++;
      }
      return { plan: p, score };
    });

    scored.sort((a, b) => b.score - a.score);
    if (scored[0]?.score > 0) return scored[0].plan;

    // Return first carrier match if no word matches
    return carrierMatches[0];
  }

  return null;
}

// Get the current plan year for analysis
function getCurrentPlanYear(): number {
  const now = new Date();
  // After October, next year's plans are available for comparison
  return now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();
}

// Check crosswalk for Medicare Advantage plans
async function checkMACrosswalk(
  planName: string,
  carrier: string
): Promise<MACrosswalkEntry | null> {
  try {
    return await lookupCrosswalkByName(planName, carrier);
  } catch (error) {
    console.warn("Crosswalk lookup error:", error);
    return null;
  }
}

// Create danger from crosswalk entry
function createCrosswalkDanger(entry: MACrosswalkEntry): DangerResult | null {
  switch (entry.status) {
    case "terminated":
      return {
        type: "terminated",
        severity: 3,
        priority: 1, // URGENT
        description: `Plan "${entry.previousPlanName}" has been terminated with no successor plan. Client is ORPHANED and must actively choose a new plan before AEP ends.`,
      };

    case "crosswalked":
      return {
        type: "crosswalked",
        severity: 2,
        priority: 2, // HIGH
        description: `Plan "${entry.previousPlanName}" is being consolidated. Client will be auto-enrolled in "${entry.currentPlanName}". Review if a better option exists.`,
        crosswalkedTo: entry.currentPlanName || undefined,
      };

    case "service_area_reduction":
      return {
        type: "service_area_reduction",
        severity: 2,
        priority: 3, // MEDIUM
        description: `Plan "${entry.previousPlanName}" has reduced its service area. Verify client's county is still covered.`,
      };

    case "service_area_expansion":
      // Good news - no danger, but could be noted
      return null;

    case "renewed":
      // No action needed
      return null;

    default:
      return null;
  }
}

// Analyze a single client for dangers using real CMS data + AI
export async function analyzeClient(client: Client): Promise<DangerResult[]> {
  const dangers: DangerResult[] = [];
  const planYear = getCurrentPlanYear();

  // Determine client's state (default to WA if not set)
  const clientState = client.state || "WA";

  // NEW: Layer 0 - Check crosswalk data first for Medicare clients
  // This gives us precise status from CMS data
  const isMedicare = client.plan_category === "Medicare" ||
    client.plan_name?.toLowerCase().includes("medicare") ||
    client.plan_name?.toLowerCase().includes("advantage");

  if (isMedicare) {
    const crosswalkEntry = await checkMACrosswalk(client.plan_name, client.carrier);
    if (crosswalkEntry) {
      const crosswalkDanger = createCrosswalkDanger(crosswalkEntry);
      if (crosswalkDanger) {
        dangers.push(crosswalkDanger);
        // If terminated, no need to check further - client needs new plan
        if (crosswalkEntry.status === "terminated") {
          // Try to get AI replacement suggestions
          if (isAIEnabled()) {
            try {
              const availablePlans = await loadPlansForState(clientState);
              const suggestions = await suggestReplacements(
                null,
                availablePlans,
                { name: client.name, state: clientState, countyName: client.county_name }
              );
              if (suggestions.suggestions.length > 0) {
                crosswalkDanger.aiSuggestions = suggestions.suggestions;
                crosswalkDanger.aiSummary = suggestions.summary;
              }
            } catch (error) {
              console.error("AI suggestions error:", error);
            }
          }
          return dangers;
        }
      }
    }
  }

  // Layer 1: Try rule-based matching first
  let plan = await findMatchingPlanFromJSON(
    client.plan_name,
    client.carrier,
    clientState,
    client.plan_id
  );

  let aiMatchInfo: { confidence: number; reasoning: string } | null = null;

  // Layer 2: If no match and AI is enabled, try AI fuzzy matching
  if (!plan && isAIEnabled()) {
    try {
      const availablePlans = await loadPlansForState(clientState);
      const aiMatch = await matchPlanWithAI(
        { name: client.plan_name, carrier: client.carrier, state: clientState },
        availablePlans
      );

      if (aiMatch.matchedPlanId && aiMatch.confidence > 0.7) {
        plan = availablePlans.find((p) => p.id === aiMatch.matchedPlanId) || null;
        aiMatchInfo = { confidence: aiMatch.confidence, reasoning: aiMatch.reasoning };
      }
    } catch (error) {
      console.error("AI plan matching error:", error);
    }
  }

  if (!plan) {
    // Plan not found even with AI - likely discontinued
    const danger: DangerResult = {
      type: "discontinued",
      severity: 2,
      priority: 3, // MEDIUM - less urgent than crosswalk-confirmed terminated
      description: `Plan "${client.plan_name}" from ${client.carrier} not found in ${planYear} CMS data. May be discontinued or renamed.`,
    };

    // Try to get AI replacement suggestions even for unknown plans
    if (isAIEnabled()) {
      try {
        const availablePlans = await loadPlansForState(clientState);
        const suggestions = await suggestReplacements(
          null, // No matched plan
          availablePlans,
          { name: client.name, state: clientState, countyName: client.county_name }
        );
        if (suggestions.suggestions.length > 0) {
          danger.aiSuggestions = suggestions.suggestions;
          danger.aiSummary = suggestions.summary;
        }
      } catch (error) {
        console.error("AI suggestions error:", error);
      }
    }

    dangers.push(danger);
    return dangers;
  }

  // Add AI match info if we used AI
  const baseAIInfo = aiMatchInfo
    ? { aiMatchConfidence: aiMatchInfo.confidence, aiMatchReasoning: aiMatchInfo.reasoning }
    : {};

  // Check if plan is discontinued
  if (plan.status === "discontinued") {
    const danger: DangerResult = {
      type: "discontinued",
      severity: 3,
      priority: 2, // HIGH - needs action but not as urgent as confirmed terminated
      description: `${plan.planName} is no longer offered in ${planYear}. Client needs to select a new plan.`,
      ...baseAIInfo,
    };

    // Get AI replacement suggestions
    if (isAIEnabled()) {
      try {
        const availablePlans = await loadPlansForState(clientState);
        const suggestions = await suggestReplacements(
          plan,
          availablePlans,
          { name: client.name, state: clientState, countyName: client.county_name }
        );
        danger.aiSuggestions = suggestions.suggestions;
        danger.aiSummary = suggestions.summary;
      } catch (error) {
        console.error("AI suggestions error:", error);
      }
    }

    dangers.push(danger);
  }

  // Check if plan is sanctioned (Medicare Advantage)
  if (plan.status === "sanctioned") {
    const danger: DangerResult = {
      type: "discontinued",
      severity: 3,
      priority: 2, // HIGH - sanctioned plans need review
      description: `${plan.planName} is under CMS sanction. New enrollment may be restricted.`,
      ...baseAIInfo,
    };

    // Get replacement suggestions for sanctioned plans too
    if (isAIEnabled()) {
      try {
        const availablePlans = await loadPlansForState(clientState);
        const suggestions = await suggestReplacements(
          plan,
          availablePlans,
          { name: client.name, state: clientState, countyName: client.county_name }
        );
        danger.aiSuggestions = suggestions.suggestions;
        danger.aiSummary = suggestions.summary;
      } catch (error) {
        console.error("AI suggestions error:", error);
      }
    }

    dangers.push(danger);
  }

  // Check if plan is suspended
  if (plan.status === "suspended") {
    dangers.push({
      type: "discontinued",
      severity: 2,
      priority: 3, // MEDIUM - suspended but may resume
      description: `${plan.planName} enrollment is suspended. Contact carrier for details.`,
      ...baseAIInfo,
    });
  }

  // Check premium hike
  const premiumChange = plan.premiumChangePercent || 0;
  if (premiumChange > DANGER_THRESHOLDS.PREMIUM_HIKE_PERCENT) {
    let severity: Severity = 1;
    let priority: Priority = 4; // LOW by default
    if (premiumChange > DANGER_THRESHOLDS.PREMIUM_HIKE_SEVERE) {
      severity = 3;
      priority = 3; // MEDIUM for severe increases
    } else if (premiumChange > DANGER_THRESHOLDS.PREMIUM_HIKE_MODERATE) {
      severity = 2;
      priority = 3; // MEDIUM for moderate increases
    }

    dangers.push({
      type: "premium_hike",
      severity,
      priority,
      description: `Premium increased by ${premiumChange.toFixed(1)}% from ${planYear - 1} to ${planYear}.`,
      previousValue: plan.previousYearPremium?.toString() || undefined,
      newValue: plan.premium?.toString() || undefined,
      percentChange: premiumChange,
      ...baseAIInfo,
    });
  }

  // Check for MA-specific issues
  if (plan.planType === "MA" && plan.maData) {
    // Check for low star rating (risky plan)
    if (plan.maData.starRating && plan.maData.starRating < 3) {
      dangers.push({
        type: "premium_hike",
        severity: 1,
        priority: 4, // LOW - informational
        description: `${plan.planName} has a low star rating (${plan.maData.starRating}). Consider reviewing plan quality.`,
        ...baseAIInfo,
      });
    }
  }

  // Generate overall AI summary if we have dangers and AI is enabled
  if (dangers.length > 0 && isAIEnabled() && !dangers[0].aiSummary) {
    try {
      const summary = await generateRiskSummary(
        client,
        dangers,
        plan,
        dangers[0].aiSuggestions
      );
      // Add summary to the first (most important) danger
      dangers[0].aiSummary = summary;
    } catch (error) {
      console.error("AI summary error:", error);
    }
  }

  return dangers;
}

// Fast analysis for newly uploaded clients (NO AI - rule-based only)
// Used during upload for quick feedback
export async function analyzeNewClients(clientIds: string[]): Promise<{
  analyzed: number;
  flagsCreated: number;
}> {
  if (clientIds.length === 0) {
    return { analyzed: 0, flagsCreated: 0 };
  }

  const supabase = getDb();

  // Get only the specified clients
  const { data: clients, error } = await supabase
    .from(TABLES.CLIENTS)
    .select("*")
    .in("id", clientIds);

  if (error) throw error;
  if (!clients || clients.length === 0) {
    return { analyzed: 0, flagsCreated: 0 };
  }

  // Process clients in parallel batches (fast, no AI)
  const BATCH_SIZE = 20;
  const allFlags: NewDangerFlag[] = [];

  for (let i = 0; i < clients.length; i += BATCH_SIZE) {
    const batch = clients.slice(i, i + BATCH_SIZE);

    // Analyze batch in parallel - using fast rule-based only
    const batchResults = await Promise.all(
      batch.map(async (client) => ({
        clientId: client.id,
        planId: client.plan_id || null,
        dangers: await analyzeClientFast(client as Client), // Fast version, no AI
      }))
    );

    // Collect flags
    for (const { clientId, planId, dangers } of batchResults) {
      for (const danger of dangers) {
        allFlags.push({
          client_id: clientId,
          plan_id: planId,
          danger_type: danger.type,
          severity: danger.severity,
          priority: danger.priority,
          description: danger.description,
          previous_value: danger.previousValue || null,
          new_value: danger.newValue || null,
          percent_change: danger.percentChange || null,
          crosswalked_to: danger.crosswalkedTo || null,
          is_resolved: false,
          resolved_at: null,
          status: "open",
          follow_up_date: null,
          resolution_notes: null,
        });
      }
    }
  }

  // Bulk insert all flags
  let flagsCreated = 0;
  if (allFlags.length > 0) {
    const INSERT_BATCH_SIZE = 100;
    for (let i = 0; i < allFlags.length; i += INSERT_BATCH_SIZE) {
      const batch = allFlags.slice(i, i + INSERT_BATCH_SIZE);
      const { error: insertError, data } = await supabase
        .from(TABLES.DANGER_FLAGS)
        .insert(batch)
        .select("id");

      if (!insertError && data) {
        flagsCreated += data.length;
      }
    }
  }

  // Update clients with current CMS data version
  const currentVersion = await getCurrentDataVersion();
  await supabase
    .from(TABLES.CLIENTS)
    .update({
      analyzed_with_data_version: currentVersion,
    })
    .in("id", clientIds);

  return {
    analyzed: clients.length,
    flagsCreated,
  };
}

// Fast client analysis - rule-based only, NO AI calls
// Used during upload for quick feedback
async function analyzeClientFast(client: Client): Promise<DangerResult[]> {
  const dangers: DangerResult[] = [];
  const planYear = getCurrentPlanYear();
  const clientState = client.state || "WA";

  // Check crosswalk data first for Medicare clients
  const isMedicare = client.plan_category === "Medicare" ||
    client.plan_name?.toLowerCase().includes("medicare") ||
    client.plan_name?.toLowerCase().includes("advantage");

  if (isMedicare) {
    const crosswalkEntry = await checkMACrosswalk(client.plan_name, client.carrier);
    if (crosswalkEntry) {
      const crosswalkDanger = createCrosswalkDanger(crosswalkEntry);
      if (crosswalkDanger) {
        dangers.push(crosswalkDanger);
        if (crosswalkEntry.status === "terminated") {
          return dangers; // Client needs new plan, no need to check further
        }
      }
    }
  }

  // Rule-based plan matching (no AI)
  const plan = await findMatchingPlanFromJSON(
    client.plan_name,
    client.carrier,
    clientState,
    client.plan_id
  );

  if (!plan) {
    // Plan not found - likely discontinued
    dangers.push({
      type: "discontinued",
      severity: 2,
      priority: 3,
      description: `Plan "${client.plan_name}" from ${client.carrier} not found in ${planYear} CMS data. May be discontinued or renamed.`,
    });
    return dangers;
  }

  // Check plan status
  if (plan.status === "discontinued") {
    dangers.push({
      type: "discontinued",
      severity: 3,
      priority: 2,
      description: `${plan.planName} is no longer offered in ${planYear}. Client needs to select a new plan.`,
    });
  }

  if (plan.status === "sanctioned") {
    dangers.push({
      type: "discontinued",
      severity: 3,
      priority: 2,
      description: `${plan.planName} is under CMS sanction. New enrollment may be restricted.`,
    });
  }

  // Check premium hike
  const premiumChange = plan.premiumChangePercent || 0;
  if (premiumChange > DANGER_THRESHOLDS.PREMIUM_HIKE_PERCENT) {
    let severity: Severity = 1;
    let priority: Priority = 4;
    if (premiumChange > DANGER_THRESHOLDS.PREMIUM_HIKE_SEVERE) {
      severity = 3;
      priority = 3;
    } else if (premiumChange > DANGER_THRESHOLDS.PREMIUM_HIKE_MODERATE) {
      severity = 2;
      priority = 3;
    }

    dangers.push({
      type: "premium_hike",
      severity,
      priority,
      description: `Premium increased by ${premiumChange.toFixed(1)}% from ${planYear - 1} to ${planYear}.`,
      previousValue: plan.previousYearPremium?.toString() || undefined,
      newValue: plan.premium?.toString() || undefined,
      percentChange: premiumChange,
    });
  }

  return dangers;
}

// Analyze all clients and create danger flags
// Optimized with parallel processing and batch operations
// This version includes AI when enabled (use for "Re-analyze All" button)
// Options:
// - forceReanalyze: If true, re-analyze ALL clients regardless of version
// By default, only analyzes "stale" clients (version mismatch or never analyzed)
export async function analyzeAllClients(options?: {
  forceReanalyze?: boolean;
}): Promise<{
  analyzed: number;
  flagsCreated: number;
  skipped: number;
  dataVersion: string;
}> {
  const supabase = getDb();
  const { forceReanalyze = false } = options || {};

  // Get current CMS data version
  const currentVersion = await getCurrentDataVersion();

  // Get clients to analyze
  let clientIds: string[];

  if (forceReanalyze) {
    // Get ALL client IDs
    const { data } = await supabase.from(TABLES.CLIENTS).select("id");
    clientIds = data?.map((c) => c.id) || [];
  } else {
    // Get only stale client IDs (version mismatch or never analyzed)
    clientIds = await getStaleClientIds();
  }

  // Get full client data for clients we need to analyze
  const { data: allClients, error } = await supabase
    .from(TABLES.CLIENTS)
    .select("*")
    .in("id", clientIds);

  if (error) throw error;

  if (!allClients || allClients.length === 0) {
    // Get total count to calculate skipped
    const { count: totalCount } = await supabase
      .from(TABLES.CLIENTS)
      .select("*", { count: "exact", head: true });

    return {
      analyzed: 0,
      flagsCreated: 0,
      skipped: totalCount || 0,
      dataVersion: currentVersion,
    };
  }

  // Calculate skipped count
  const { count: totalCount } = await supabase
    .from(TABLES.CLIENTS)
    .select("*", { count: "exact", head: true });

  const skippedCount = (totalCount || 0) - allClients.length;

  // Bulk delete all existing flags for clients we're analyzing
  const analyzeClientIds = allClients.map((c) => c.id);
  await supabase
    .from(TABLES.DANGER_FLAGS)
    .delete()
    .in("client_id", analyzeClientIds);

  // Process clients in parallel batches (rule-based only for speed)
  // AI recommendations are fetched on-demand per client
  const BATCH_SIZE = 20; // Process 20 clients concurrently (fast without AI)
  const allResults: { clientId: string; planId: string | null; dangers: DangerResult[] }[] = [];

  for (let i = 0; i < allClients.length; i += BATCH_SIZE) {
    const batch = allClients.slice(i, i + BATCH_SIZE);

    // Analyze batch in parallel - using fast rule-based analysis
    const batchResults = await Promise.all(
      batch.map(async (client) => ({
        clientId: client.id,
        planId: client.plan_id || null,
        dangers: await analyzeClientFast(client as Client),
      }))
    );

    allResults.push(...batchResults);
  }

  // Collect all flags for bulk insert
  const allFlags: NewDangerFlag[] = [];

  for (const { clientId, planId, dangers } of allResults) {
    for (const danger of dangers) {
      allFlags.push({
        client_id: clientId,
        plan_id: planId,
        danger_type: danger.type,
        severity: danger.severity,
        priority: danger.priority,
        description: danger.description,
        previous_value: danger.previousValue || null,
        new_value: danger.newValue || null,
        percent_change: danger.percentChange || null,
        crosswalked_to: danger.crosswalkedTo || null,
        is_resolved: false,
        resolved_at: null,
        // CRM fields with defaults
        status: "open",
        follow_up_date: null,
        resolution_notes: null,
      });
    }
  }

  // Bulk insert all flags at once
  let flagsCreated = 0;
  if (allFlags.length > 0) {
    // Supabase has a limit on batch size, so insert in chunks
    const INSERT_BATCH_SIZE = 100;
    for (let i = 0; i < allFlags.length; i += INSERT_BATCH_SIZE) {
      const batch = allFlags.slice(i, i + INSERT_BATCH_SIZE);
      const { error: insertError, data } = await supabase
        .from(TABLES.DANGER_FLAGS)
        .insert(batch)
        .select("id");

      if (!insertError && data) {
        flagsCreated += data.length;
      }
    }
  }

  // Update clients with current CMS data version
  await supabase
    .from(TABLES.CLIENTS)
    .update({
      analyzed_with_data_version: currentVersion,
    })
    .in("id", analyzeClientIds);

  return {
    analyzed: allClients.length,
    flagsCreated,
    skipped: skippedCount,
    dataVersion: currentVersion,
  };
}

// Get danger summary statistics
export async function getDangerSummary() {
  const supabase = getDb();

  const { data: allFlags, error: flagsError } = await supabase
    .from(TABLES.DANGER_FLAGS)
    .select("danger_type, severity, priority, client_id")
    .eq("is_resolved", false);

  if (flagsError) throw flagsError;

  const { data: allClients, error: clientsError } = await supabase
    .from(TABLES.CLIENTS)
    .select("id");

  if (clientsError) throw clientsError;

  const uniqueClientsAtRisk = new Set((allFlags || []).map((f) => f.client_id));

  const byType = {
    discontinued: (allFlags || []).filter((f) => f.danger_type === "discontinued").length,
    premiumHike: (allFlags || []).filter((f) => f.danger_type === "premium_hike").length,
    countyExit: (allFlags || []).filter((f) => f.danger_type === "county_exit").length,
    terminated: (allFlags || []).filter((f) => f.danger_type === "terminated").length,
    crosswalked: (allFlags || []).filter((f) => f.danger_type === "crosswalked").length,
    serviceAreaReduction: (allFlags || []).filter((f) => f.danger_type === "service_area_reduction").length,
  };

  const bySeverity = {
    high: (allFlags || []).filter((f) => f.severity === 3).length,
    medium: (allFlags || []).filter((f) => f.severity === 2).length,
    low: (allFlags || []).filter((f) => f.severity === 1).length,
  };

  const byPriority = {
    urgent: (allFlags || []).filter((f) => f.priority === 1).length,
    high: (allFlags || []).filter((f) => f.priority === 2).length,
    medium: (allFlags || []).filter((f) => f.priority === 3).length,
    low: (allFlags || []).filter((f) => f.priority === 4).length,
    skip: (allFlags || []).filter((f) => f.priority === 5).length,
  };

  return {
    totalClients: allClients?.length || 0,
    clientsAtRisk: uniqueClientsAtRisk.size,
    byType,
    bySeverity,
    byPriority,
    byCarrier: {},
    byState: {},
  };
}
