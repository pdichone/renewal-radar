import { NextRequest, NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";
import {
  findReplacementPlans,
  findPlanByContract,
  generateTalkingPoints,
  determineUrgencyLevel,
  calculateDaysUntilAepEnd,
} from "@/lib/analysis/plan-recommender";
import { lookupCrosswalkByName } from "@/lib/data/ma-crosswalk";
import { generateRecommendationSummary, isAIEnabled } from "@/lib/ai/claude";
import type { Client } from "@/lib/supabase/client";
import type { CurrentPlanInfo, CrosswalkInfo, CrosswalkDestinationPlan } from "@/types/recommendations";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const clientId = searchParams.get("clientId");
  const enhance = searchParams.get("enhance") === "true"; // AI enhancement flag

  if (!clientId) {
    return NextResponse.json(
      { error: "clientId parameter is required" },
      { status: 400 }
    );
  }

  try {
    const supabase = getDb();

    // Fetch client data
    const { data: client, error: clientError } = await supabase
      .from(TABLES.CLIENTS)
      .select("*")
      .eq("id", clientId)
      .single();

    if (clientError || !client) {
      return NextResponse.json(
        { error: "Client not found" },
        { status: 404 }
      );
    }

    // Fetch danger flag for this client to get additional context
    const { data: dangerFlag } = await supabase
      .from(TABLES.DANGER_FLAGS)
      .select("*")
      .eq("client_id", clientId)
      .eq("is_resolved", false)
      .order("priority", { ascending: true })
      .limit(1)
      .single();

    // Build current plan info from client and danger flag data
    const currentPlanInfo: CurrentPlanInfo = {
      name: client.plan_name || "Unknown Plan",
      carrier: client.carrier || "Unknown Carrier",
      premium: client.current_premium,
    };

    // If we have danger flag with previous values, use those
    if (dangerFlag?.previous_value) {
      // Try to parse premium from previous_value if it's a number
      const prevValue = parseFloat(dangerFlag.previous_value);
      if (!isNaN(prevValue) && prevValue > 0) {
        currentPlanInfo.premium = prevValue;
      }
    }

    // Find replacement plans
    const recommendations = await findReplacementPlans(
      client as Client,
      currentPlanInfo
    );

    // Enhance with crosswalk data if this is a Medicare plan
    let crosswalkInfo: CrosswalkInfo | undefined;
    let crosswalkDestinationPlan: CrosswalkDestinationPlan | undefined;

    if (client.plan_category === "Medicare" || !client.plan_category) {
      // Try to look up crosswalk status by plan name
      const crosswalkEntry = await lookupCrosswalkByName(
        client.plan_name || "",
        client.carrier
      );

      if (crosswalkEntry) {
        crosswalkInfo = {
          status: crosswalkEntry.status,
        };

        // If crosswalked, get the destination plan details
        if (
          crosswalkEntry.status === "crosswalked" &&
          crosswalkEntry.currentContractId &&
          crosswalkEntry.currentPlanId
        ) {
          const destPlan = await findPlanByContract(
            crosswalkEntry.currentContractId,
            crosswalkEntry.currentPlanId,
            client.state || "WA"
          );

          if (destPlan) {
            const destPremium =
              (destPlan.partCPremium || 0) + (destPlan.partDTotalPremium || 0);

            crosswalkDestinationPlan = {
              name: destPlan.planName,
              carrier: destPlan.organizationMarketingName,
              premium: destPremium,
              starRating: destPlan.overallStarRating,
              planType: destPlan.planType,
              moop: destPlan.inNetworkMOOP,
            };

            crosswalkInfo.destinationPlan = crosswalkDestinationPlan;

            // Update recommendations with comparison to crosswalk
            for (const rec of recommendations.recommendations) {
              if (rec.planCategory === "MA") {
                rec.comparisonToAuto = {
                  premiumDiff: (rec.premium || 0) - destPremium,
                  ratingDiff:
                    (rec.starRating || 0) - (destPlan.overallStarRating || 0),
                  moopDiff: (rec.moop || 0) - (destPlan.inNetworkMOOP || 0),
                };
                // Better if cheaper OR same price with better rating
                rec.betterThanCrosswalk =
                  rec.comparisonToAuto.premiumDiff < 0 ||
                  (rec.comparisonToAuto.premiumDiff <= 0 &&
                    rec.comparisonToAuto.ratingDiff > 0);
              }
            }
          }
        }

        // Update urgency based on danger type
        const daysUntilAep = calculateDaysUntilAepEnd();
        recommendations.urgencyLevel = determineUrgencyLevel(
          dangerFlag?.danger_type || crosswalkEntry.status,
          daysUntilAep
        );

        // Regenerate talking points with crosswalk context
        if (recommendations.recommendations.length > 0) {
          recommendations.talkingPoints = generateTalkingPoints(
            currentPlanInfo,
            recommendations.recommendations[0],
            crosswalkDestinationPlan,
            dangerFlag?.danger_type || crosswalkEntry.status
          );
        }
      }
    }

    // Add crosswalk info to response
    if (crosswalkInfo) {
      recommendations.crosswalkInfo = crosswalkInfo;
    }

    // Generate AI summary if requested and AI is available
    if (enhance && isAIEnabled() && recommendations.recommendations.length > 0) {
      try {
        const aiSummary = await generateRecommendationSummary(
          {
            name: client.name || "Client",
            planName: client.plan_name || "Unknown Plan",
            carrier: client.carrier || "Unknown Carrier",
            state: client.state || "WA",
            countyName: client.county_name,
          },
          dangerFlag?.danger_type || crosswalkInfo?.status || "unknown",
          recommendations.recommendations.map((r) => ({
            planName: r.planName,
            carrier: r.carrier,
            premium: r.premium,
          })),
          crosswalkInfo?.destinationPlan
            ? {
                name: crosswalkInfo.destinationPlan.name,
                carrier: crosswalkInfo.destinationPlan.carrier,
                premium: crosswalkInfo.destinationPlan.premium ?? 0,
              }
            : null
        );

        if (aiSummary) {
          recommendations.aiSummary = aiSummary;
        }
      } catch (error) {
        console.error("AI summary generation failed:", error);
        // Continue without AI summary
      }
    }

    return NextResponse.json({
      ...recommendations,
      aiEnabled: isAIEnabled(),
    });
  } catch (error) {
    console.error("Error fetching recommendations:", error);
    return NextResponse.json(
      { error: "Failed to generate recommendations" },
      { status: 500 }
    );
  }
}
