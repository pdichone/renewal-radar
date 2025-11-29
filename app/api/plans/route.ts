import { NextRequest, NextResponse } from "next/server";
import { getAllPlans, getCarriers, type PlanType, type PlanStatus } from "@/lib/data";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const state = searchParams.get("state") || "WA";
    const yearParam = searchParams.get("year");
    const year = yearParam ? parseInt(yearParam) : undefined;
    const type = searchParams.get("type") as PlanType | null;
    const carrier = searchParams.get("carrier");
    const status = searchParams.get("status") as PlanStatus | null;
    const search = searchParams.get("search");

    // Build query options
    const planTypes: PlanType[] = type ? [type] : ["ACA", "MA"];

    // Get plans from JSON data layer (uses metadata for year if not specified)
    const plans = await getAllPlans({
      state,
      year,
      planTypes,
      carrier: carrier || undefined,
      status: status || undefined,
      search: search || undefined,
    });

    // Sort by carrier, then plan name
    plans.sort((a, b) => {
      const carrierCompare = a.carrier.localeCompare(b.carrier);
      if (carrierCompare !== 0) return carrierCompare;
      return a.planName.localeCompare(b.planName);
    });

    // Transform to match expected format
    const formattedPlans = plans.map((plan) => ({
      id: plan.id,
      externalId: plan.id,
      planName: plan.planName,
      carrier: plan.carrier,
      planType: plan.acaData?.planType || plan.maData?.planType || null,
      metalLevel: plan.acaData?.metalLevel || null,
      monthlyPremium: plan.premium?.toString() || null,
      previousYearPremium: plan.previousYearPremium?.toString() || null,
      premiumChangePercent: plan.premiumChangePercent?.toString() || null,
      status: plan.status,
      planYear: plan.planYear,
      // Include type for filtering
      dataType: plan.planType,
      // MA-specific fields
      starRating: plan.maData?.starRating || null,
      partCPremium: plan.maData?.partCPremium || null,
      partDPremium: plan.maData?.partDTotalPremium || null,
    }));

    return NextResponse.json(formattedPlans);
  } catch (error) {
    console.error("Error fetching plans:", error);
    return NextResponse.json(
      { error: "Failed to fetch plans" },
      { status: 500 }
    );
  }
}

// Get available carriers for filter dropdown
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { state = "WA", year = new Date().getFullYear(), type } = body;

    const carriers = await getCarriers(state, year, type as PlanType | undefined);
    return NextResponse.json({ carriers });
  } catch (error) {
    console.error("Error fetching carriers:", error);
    return NextResponse.json(
      { error: "Failed to fetch carriers" },
      { status: 500 }
    );
  }
}
