import { NextRequest, NextResponse } from "next/server";
import { analyzeAllClients } from "@/lib/analysis/danger-detector";
import { getDataFreshnessStatus } from "@/lib/data/version";

// GET /api/danger/analyze - Get analysis status (stale count, current version)
export async function GET() {
  try {
    const status = await getDataFreshnessStatus();

    return NextResponse.json({
      success: true,
      currentDataVersion: status.currentVersion,
      lastUpdated: status.lastUpdated.toISOString(),
      staleClientCount: status.staleClientCount,
      totalClientCount: status.totalClientCount,
      allClientsCurrentVersion: status.staleClientCount === 0,
    });
  } catch (error) {
    console.error("Error getting analysis status:", error);
    return NextResponse.json(
      { error: "Failed to get analysis status" },
      { status: 500 }
    );
  }
}

// POST /api/danger/analyze - Run analysis on stale clients
// Query params:
// - force=true: Re-analyze ALL clients regardless of version
export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const forceReanalyze = searchParams.get("force") === "true";

    const result = await analyzeAllClients({
      forceReanalyze,
    });

    let message: string;
    if (result.analyzed === 0 && result.skipped > 0) {
      message = `All ${result.skipped} clients are already analyzed with the latest CMS data (${result.dataVersion}).`;
    } else if (result.skipped > 0) {
      message = `Analyzed ${result.analyzed} stale clients and found ${result.flagsCreated} risks. ${result.skipped} clients already up-to-date.`;
    } else {
      message = `Analyzed ${result.analyzed} clients and found ${result.flagsCreated} risks.`;
    }

    return NextResponse.json({
      success: true,
      analyzed: result.analyzed,
      flagsCreated: result.flagsCreated,
      skipped: result.skipped,
      dataVersion: result.dataVersion,
      message,
    });
  } catch (error) {
    console.error("Error analyzing clients:", error);
    return NextResponse.json(
      { error: "Failed to analyze clients" },
      { status: 500 }
    );
  }
}
