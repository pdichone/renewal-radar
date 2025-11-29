import { NextRequest, NextResponse } from "next/server";
import {
  detectMarketOpportunities,
  getOpportunitySummary,
  getOpportunityByCounty,
} from "@/lib/analysis/opportunity-detector";

// Default states if none specified
const DEFAULT_STATES = ["WA", "ID", "OR"];

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const statesParam = searchParams.get("states");
  const county = searchParams.get("county");
  const state = searchParams.get("state");
  const summaryOnly = searchParams.get("summary") === "true";

  // Parse states
  const states = statesParam
    ? statesParam.split(",").map((s) => s.trim().toUpperCase())
    : DEFAULT_STATES;

  try {
    // If requesting a specific county
    if (county && state) {
      const opportunity = await getOpportunityByCounty(state, county);
      if (!opportunity) {
        return NextResponse.json(
          { error: "No opportunity found for this county" },
          { status: 404 }
        );
      }
      return NextResponse.json(opportunity);
    }

    // If only summary requested
    if (summaryOnly) {
      const summary = await getOpportunitySummary(states);
      return NextResponse.json(summary);
    }

    // Full opportunities list
    const opportunities = await detectMarketOpportunities(states);
    const summary = await getOpportunitySummary(states);

    return NextResponse.json({
      opportunities,
      summary,
    });
  } catch (error) {
    console.error("Error detecting opportunities:", error);
    return NextResponse.json(
      { error: "Failed to detect market opportunities" },
      { status: 500 }
    );
  }
}
