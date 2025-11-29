import { NextResponse } from "next/server";
import { analyzeAllClients } from "@/lib/analysis/danger-detector";

export async function POST() {
  try {
    const result = await analyzeAllClients();

    return NextResponse.json({
      success: true,
      analyzed: result.analyzed,
      flagsCreated: result.flagsCreated,
      message: `Analyzed ${result.analyzed} clients and created ${result.flagsCreated} danger flags.`,
    });
  } catch (error) {
    console.error("Error analyzing clients:", error);
    return NextResponse.json(
      { error: "Failed to analyze clients" },
      { status: 500 }
    );
  }
}
