import { NextRequest, NextResponse } from "next/server";
import {
  importStatePUF,
  clearStateData,
  parsePlansCSV,
} from "@/lib/db/import-puf";

// Maximum file size: 50MB - use route segment config
export const maxDuration = 60; // seconds

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();

    // Get required files
    const plansFile = formData.get("plans") as File | null;
    const ratesFile = formData.get("rates") as File | null;
    const serviceAreasFile = formData.get("serviceAreas") as File | null;

    // Get options
    const state = (formData.get("state") as string) || "WA";
    const planYear = parseInt((formData.get("planYear") as string) || "2025");
    const clearExisting = formData.get("clearExisting") === "true";

    // Validate required files
    if (!plansFile || !ratesFile || !serviceAreasFile) {
      return NextResponse.json(
        {
          error: "Missing required files",
          required: ["plans", "rates", "serviceAreas"],
          received: {
            plans: !!plansFile,
            rates: !!ratesFile,
            serviceAreas: !!serviceAreasFile,
          },
        },
        { status: 400 }
      );
    }

    // Read file contents
    const plansCSV = await plansFile.text();
    const ratesCSV = await ratesFile.text();
    const serviceAreasCSV = await serviceAreasFile.text();

    // Validate CSV content (check headers)
    try {
      const testPlans = parsePlansCSV(plansCSV.substring(0, 5000));
      if (testPlans.length === 0) {
        // Try to parse and check if it's just empty or malformed
        const lines = plansCSV.split("\n").slice(0, 5);
        return NextResponse.json(
          {
            error: "Plans CSV appears empty or malformed",
            preview: lines,
          },
          { status: 400 }
        );
      }
    } catch (parseError) {
      return NextResponse.json(
        {
          error: "Failed to parse Plans CSV",
          details: String(parseError),
        },
        { status: 400 }
      );
    }

    // Clear existing data if requested
    if (clearExisting) {
      await clearStateData(state, planYear);
    }

    // Run import
    const result = await importStatePUF(
      plansCSV,
      ratesCSV,
      serviceAreasCSV,
      state,
      planYear
    );

    return NextResponse.json({
      success: result.success,
      message: `Imported ${result.plansImported} plans, applied ${result.ratesApplied} rates, created ${result.serviceAreasImported} service areas`,
      details: {
        state,
        planYear,
        plansImported: result.plansImported,
        ratesApplied: result.ratesApplied,
        serviceAreasImported: result.serviceAreasImported,
        errors: result.errors.slice(0, 10), // Limit errors in response
        totalErrors: result.errors.length,
      },
    });
  } catch (error) {
    console.error("Import error:", error);
    return NextResponse.json(
      {
        error: "Import failed",
        details: String(error),
      },
      { status: 500 }
    );
  }
}

// GET endpoint to check import status / get available states
export async function GET() {
  return NextResponse.json({
    supportedStates: ["WA", "ID", "OR"],
    requiredFiles: {
      plans: "State Plans CSV (e.g., WAPlans05022025.csv)",
      rates: "State Rates CSV (e.g., WARates05022025.csv)",
      serviceAreas: "State Service Areas CSV (e.g., WAServiceAreas05022025.csv)",
    },
    options: {
      state: "2-letter state code (default: WA)",
      planYear: "Plan year (default: 2025)",
      clearExisting: "Clear existing data before import (default: false)",
    },
    dataSource: "https://data.cms.gov/marketplace-public-use-files",
  });
}
