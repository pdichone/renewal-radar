/**
 * Claude AI integration for intelligent plan analysis
 * Uses Anthropic's Claude API for fuzzy matching and recommendations
 */

import Anthropic from "@anthropic-ai/sdk";
import type { UnifiedPlan } from "@/lib/data";
import type { Client } from "@/lib/db";

// Initialize Anthropic client
const anthropic = new Anthropic();

// Model to use for analysis (Haiku for speed/cost, Sonnet for quality)
const MODEL = "claude-sonnet-4-20250514";

interface PlanMatchResult {
  matchedPlanId: string | null;
  confidence: number;
  reasoning: string;
}

interface ReplacementSuggestion {
  planId: string;
  planName: string;
  carrier: string;
  premium: number | null;
  reason: string;
}

interface ReplacementResult {
  suggestions: ReplacementSuggestion[];
  summary: string;
}

/**
 * Use AI to fuzzy match a client's plan to CMS data
 * Called when exact string matching fails
 */
export async function matchPlanWithAI(
  clientPlan: { name: string; carrier: string; state: string },
  availablePlans: UnifiedPlan[]
): Promise<PlanMatchResult> {
  // Pre-filter to top 30 plans by carrier similarity
  const candidatePlans = filterCandidatePlans(clientPlan, availablePlans, 30);

  if (candidatePlans.length === 0) {
    return {
      matchedPlanId: null,
      confidence: 0,
      reasoning: "No candidate plans found for this carrier in this state.",
    };
  }

  const planList = candidatePlans
    .map(
      (p) =>
        `- ID: ${p.id} | Name: "${p.planName}" | Carrier: ${p.carrier} | Type: ${p.planType}`
    )
    .join("\n");

  const prompt = `You are analyzing health insurance plans for a broker. Match this client's plan to the CMS database.

Client's Current Plan:
- Name: "${clientPlan.name}"
- Carrier: "${clientPlan.carrier}"
- State: ${clientPlan.state}

Available CMS Plans:
${planList}

Your task: Find the best matching plan from the CMS database. Consider:
1. Carrier name variations (e.g., "UHC" = "UnitedHealthcare", "BCBS" = "Blue Cross Blue Shield")
2. Plan name similarities (ignore minor differences in deductible amounts, years)
3. Plan type consistency (HMO, PPO, EPO should match)

Return ONLY valid JSON (no markdown, no explanation):
{
  "matchedPlanId": "plan_id_here or null if no good match",
  "confidence": 0.0 to 1.0,
  "reasoning": "brief explanation"
}`;

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 256,
      messages: [{ role: "user", content: prompt }],
    });

    const content = response.content[0];
    if (content.type !== "text") {
      throw new Error("Unexpected response type");
    }

    const result = JSON.parse(content.text) as PlanMatchResult;
    return result;
  } catch (error) {
    console.error("AI plan matching failed:", error);
    return {
      matchedPlanId: null,
      confidence: 0,
      reasoning: "AI matching failed - falling back to rule-based matching.",
    };
  }
}

/**
 * Use AI to suggest replacement plans when a client's plan is discontinued
 */
export async function suggestReplacements(
  discontinuedPlan: UnifiedPlan | null,
  availablePlans: UnifiedPlan[],
  client: { name: string; state: string; countyName?: string | null }
): Promise<ReplacementResult> {
  if (!discontinuedPlan) {
    return {
      suggestions: [],
      summary: "Unable to find replacement suggestions - original plan unknown.",
    };
  }

  // Filter to same type (ACA/MA) and active plans
  const candidates = availablePlans.filter(
    (p) =>
      p.planType === discontinuedPlan.planType &&
      p.status === "active" &&
      p.state === discontinuedPlan.state
  );

  // Sort by premium similarity
  const sortedCandidates = candidates
    .filter((p) => p.premium !== null)
    .sort((a, b) => {
      const aPremiumDiff = Math.abs(
        (a.premium || 0) - (discontinuedPlan.premium || 0)
      );
      const bPremiumDiff = Math.abs(
        (b.premium || 0) - (discontinuedPlan.premium || 0)
      );
      return aPremiumDiff - bPremiumDiff;
    })
    .slice(0, 20);

  if (sortedCandidates.length === 0) {
    return {
      suggestions: [],
      summary: "No active replacement plans found in this state.",
    };
  }

  const planList = sortedCandidates
    .map((p) => {
      const metalOrStar =
        p.planType === "ACA"
          ? `Metal: ${p.acaData?.metalLevel || "N/A"}`
          : `Stars: ${p.maData?.starRating || "N/A"}`;
      return `- ID: ${p.id} | "${p.planName}" | ${p.carrier} | $${p.premium}/mo | ${metalOrStar}`;
    })
    .join("\n");

  const discontinuedInfo =
    discontinuedPlan.planType === "ACA"
      ? `Metal Level: ${discontinuedPlan.acaData?.metalLevel || "Unknown"}`
      : `Star Rating: ${discontinuedPlan.maData?.starRating || "Unknown"}`;

  const prompt = `A health broker needs replacement plan suggestions for a client.

Client: ${client.name}
County: ${client.countyName || "Unknown"}

DISCONTINUED Plan:
- Name: "${discontinuedPlan.planName}"
- Carrier: ${discontinuedPlan.carrier}
- Monthly Premium: $${discontinuedPlan.premium || "Unknown"}
- ${discontinuedInfo}
- Type: ${discontinuedPlan.planType === "ACA" ? "ACA Marketplace" : "Medicare Advantage"}

Available Replacement Options:
${planList}

Suggest the top 3 replacement plans. Consider:
1. Similar premium (within 20% preferred)
2. Same or better coverage level (metal/star rating)
3. Same carrier is a plus (easier transition)
4. Plan quality and value

Return ONLY valid JSON (no markdown):
{
  "suggestions": [
    {"planId": "id", "planName": "name", "carrier": "carrier", "premium": 123, "reason": "why this plan"}
  ],
  "summary": "Brief recommendation for the broker (1-2 sentences)"
}`;

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 512,
      messages: [{ role: "user", content: prompt }],
    });

    const content = response.content[0];
    if (content.type !== "text") {
      throw new Error("Unexpected response type");
    }

    const result = JSON.parse(content.text) as ReplacementResult;
    return result;
  } catch (error) {
    console.error("AI replacement suggestion failed:", error);
    // Fallback: return top 3 by premium similarity
    return {
      suggestions: sortedCandidates.slice(0, 3).map((p) => ({
        planId: p.id,
        planName: p.planName,
        carrier: p.carrier,
        premium: p.premium,
        reason: "Similar premium to discontinued plan",
      })),
      summary: "AI suggestions unavailable - showing plans with similar premiums.",
    };
  }
}

/**
 * Generate a broker-friendly risk summary for a client
 */
export async function generateRiskSummary(
  client: Client,
  dangers: Array<{ type: string; severity: number; description: string }>,
  matchedPlan: UnifiedPlan | null,
  suggestions?: ReplacementSuggestion[]
): Promise<string> {
  if (dangers.length === 0) {
    return "No immediate action required - plan is stable.";
  }

  const dangerList = dangers
    .map((d) => `- [Severity ${d.severity}/3] ${d.description}`)
    .join("\n");

  const suggestionList = suggestions
    ? suggestions
        .map((s) => `- ${s.planName} (${s.carrier}) - $${s.premium}/mo: ${s.reason}`)
        .join("\n")
    : "No replacement suggestions available.";

  const prompt = `Write a brief, actionable summary for a health insurance broker about this client's situation.

Client: ${client.name}
Current Plan: ${client.plan_name} (${client.carrier})
State: ${client.state}

Issues Detected:
${dangerList}

${suggestions ? `Recommended Replacements:\n${suggestionList}` : ""}

Write 2-3 sentences that:
1. Summarize the key risk(s)
2. Recommend specific action
3. Note any urgency

Be concise and professional. No headers or bullet points - just plain text.`;

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 200,
      messages: [{ role: "user", content: prompt }],
    });

    const content = response.content[0];
    if (content.type !== "text") {
      throw new Error("Unexpected response type");
    }

    return content.text.trim();
  } catch (error) {
    console.error("AI summary generation failed:", error);
    // Fallback to simple summary
    const highSeverity = dangers.filter((d) => d.severity >= 2);
    if (highSeverity.length > 0) {
      return `URGENT: ${highSeverity[0].description} Contact client immediately to discuss options.`;
    }
    return `Review needed: ${dangers[0].description}`;
  }
}

/**
 * Pre-filter plans to reduce token usage
 * Returns plans most likely to match based on carrier similarity
 */
function filterCandidatePlans(
  clientPlan: { name: string; carrier: string },
  plans: UnifiedPlan[],
  limit: number
): UnifiedPlan[] {
  const clientCarrierNorm = normalizeCarrier(clientPlan.carrier);
  const clientNameWords = clientPlan.name.toLowerCase().split(/\s+/);

  // Score each plan
  const scored = plans.map((plan) => {
    let score = 0;
    const planCarrierNorm = normalizeCarrier(plan.carrier);

    // Carrier matching
    if (planCarrierNorm === clientCarrierNorm) score += 100;
    else if (
      planCarrierNorm.includes(clientCarrierNorm) ||
      clientCarrierNorm.includes(planCarrierNorm)
    )
      score += 50;

    // Name word matching
    const planNameLower = plan.planName.toLowerCase();
    for (const word of clientNameWords) {
      if (word.length > 2 && planNameLower.includes(word)) score += 5;
    }

    return { plan, score };
  });

  // Return top candidates
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.plan);
}

/**
 * Normalize carrier name for comparison
 */
function normalizeCarrier(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+(of|the|health|healthcare|insurance|plan|plans|inc|llc|corp)\s*/gi, " ")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

/**
 * Check if API key is configured
 */
export function isAIEnabled(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

/**
 * Generate a personalized recommendation summary for a client
 * Used on-demand when broker clicks "Get Recommendations"
 */
export async function generateRecommendationSummary(
  client: { name: string; planName: string; carrier: string; state: string; countyName?: string | null },
  dangerType: string,
  recommendations: Array<{ planName: string; carrier: string; premium: number | null; reason?: string }>,
  crosswalkDestination?: { name: string; carrier: string; premium: number } | null
): Promise<string> {
  if (!isAIEnabled()) {
    return "";
  }

  const topRecs = recommendations.slice(0, 3);
  const recsText = topRecs
    .map((r, i) => `${i + 1}. ${r.planName} (${r.carrier}) - $${r.premium || 0}/mo`)
    .join("\n");

  let crosswalkContext = "";
  if (crosswalkDestination) {
    crosswalkContext = `
If no action is taken, ${client.name} will be auto-enrolled in: ${crosswalkDestination.name} (${crosswalkDestination.carrier}) at $${crosswalkDestination.premium}/mo.
`;
  }

  const prompt = `You are a helpful assistant for Medicare insurance brokers. Generate a brief, personalized summary (2-3 sentences) for a broker about to call their client.

Client: ${client.name}
Location: ${client.countyName || "Unknown"}, ${client.state}
Current Plan: ${client.planName} (${client.carrier})
Issue: ${dangerType.replace(/_/g, " ")}
${crosswalkContext}
Top Replacement Options:
${recsText}

Write a conversational summary the broker can use when calling the client. Focus on:
1. What happened to their plan
2. The best recommended action
3. Key talking point

Keep it under 50 words. Be warm but professional.`;

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 150,
      messages: [{ role: "user", content: prompt }],
    });

    const content = response.content[0];
    if (content.type !== "text") return "";

    return content.text.trim();
  } catch (error) {
    console.error("AI summary generation error:", error);
    return "";
  }
}
