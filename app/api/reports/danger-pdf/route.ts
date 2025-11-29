import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getDb, TABLES } from "@/lib/db";
import { getDangerSummary } from "@/lib/analysis/danger-detector";
import { DangerReportPDF } from "@/lib/pdf/danger-report";

export async function GET() {
  try {
    const supabase = getDb();

    // Get all danger flags with client info
    const { data: flags, error } = await supabase
      .from(TABLES.DANGER_FLAGS)
      .select(`
        id,
        client_id,
        danger_type,
        severity,
        description,
        rr_clients (
          name,
          carrier,
          plan_name,
          state,
          county_name
        )
      `)
      .eq("is_resolved", false)
      .order("severity", { ascending: false })
      .order("detected_at", { ascending: false });

    if (error) throw error;

    // Get summary
    const summary = await getDangerSummary();

    // Format data for PDF
    const pdfData = {
      flags: (flags || []).map((f) => {
        // Supabase returns nested relation as array or single object depending on the relationship
        const clientData = f.rr_clients;
        const client = (Array.isArray(clientData) ? clientData[0] : clientData) as {
          name: string;
          carrier: string;
          plan_name: string;
          state: string;
          county_name: string | null;
        } | null;

        return {
          clientName: client?.name || "Unknown",
          dangerType: f.danger_type,
          severity: f.severity || 1,
          carrier: client?.carrier || "Unknown",
          planName: client?.plan_name || "Unknown",
          description: f.description,
          state: client?.state || "",
          countyName: client?.county_name || "",
        };
      }),
      summary: {
        totalClients: summary.totalClients,
        clientsAtRisk: summary.clientsAtRisk,
        byType: summary.byType,
      },
      generatedAt: new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    // Generate PDF buffer
    const pdfBuffer = await renderToBuffer(
      DangerReportPDF(pdfData)
    );

    // Convert Buffer to Uint8Array for NextResponse
    const uint8Array = new Uint8Array(pdfBuffer);

    // Return PDF response
    return new NextResponse(uint8Array, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="danger-report-${new Date().toISOString().split("T")[0]}.pdf"`,
      },
    });
  } catch (error) {
    console.error("Error generating PDF:", error);
    return NextResponse.json(
      { error: "Failed to generate PDF report" },
      { status: 500 }
    );
  }
}
