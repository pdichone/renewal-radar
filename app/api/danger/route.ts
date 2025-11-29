import { NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";
import { getDangerSummary } from "@/lib/analysis/danger-detector";
import { getCommission } from "@/lib/analysis/commission-calculator";

export async function GET() {
  try {
    const supabase = getDb();

    // Get all danger flags with client info using a join
    const { data: flags, error } = await supabase
      .from(TABLES.DANGER_FLAGS)
      .select(`
        id,
        client_id,
        danger_type,
        severity,
        priority,
        description,
        previous_value,
        new_value,
        percent_change,
        crosswalked_to,
        is_resolved,
        detected_at,
        status,
        follow_up_date,
        resolution_notes,
        rr_clients (
          name,
          email,
          phone,
          carrier,
          plan_name,
          state,
          county_name,
          plan_category,
          current_premium,
          commission_amount,
          is_new_enrollment
        )
      `)
      .eq("is_resolved", false)
      .order("priority", { ascending: true }) // Sort by priority (1=URGENT first)
      .order("severity", { ascending: false })
      .order("detected_at", { ascending: false });

    if (error) throw error;

    // Transform data to match expected format
    const transformedFlags = (flags || []).map((flag) => {
      // Supabase returns nested relation as array or single object depending on the relationship
      const clientData = flag.rr_clients;
      const client = (Array.isArray(clientData) ? clientData[0] : clientData) as {
        name: string;
        email: string | null;
        phone: string | null;
        carrier: string;
        plan_name: string;
        state: string;
        county_name: string | null;
        plan_category: string | null;
        current_premium: number | null;
        commission_amount: number | null;
        is_new_enrollment: boolean | null;
      } | null;

      return {
        id: flag.id,
        clientId: flag.client_id,
        dangerType: flag.danger_type,
        severity: flag.severity,
        priority: flag.priority || 3, // Default to MEDIUM if not set
        description: flag.description,
        previousValue: flag.previous_value,
        newValue: flag.new_value,
        percentChange: flag.percent_change,
        crosswalkedTo: flag.crosswalked_to,
        isResolved: flag.is_resolved,
        detectedAt: flag.detected_at,
        // CRM fields
        status: flag.status || "open",
        followUpDate: flag.follow_up_date,
        resolutionNotes: flag.resolution_notes,
        // Client fields
        clientName: client?.name || null,
        clientEmail: client?.email || null,
        clientPhone: client?.phone || null,
        carrier: client?.carrier || null,
        planName: client?.plan_name || null,
        state: client?.state || null,
        countyName: client?.county_name || null,
        // Client CRM fields (for commission calculation)
        planCategory: client?.plan_category || null,
        currentPremium: client?.current_premium || null,
        commissionAmount: client?.commission_amount || null,
        isNewEnrollment: client?.is_new_enrollment ?? true,
      };
    });

    // Get summary
    const summary = await getDangerSummary();

    // Calculate commission and progress summaries
    const commissionSummary = {
      totalAtRisk: 0,
      totalSaved: 0,
      byPriority: { urgent: 0, high: 0, medium: 0, low: 0 },
      byStatus: { open: 0, contacted: 0, enrolled: 0, declined: 0, deferred: 0 },
    };

    const progressSummary = {
      total: transformedFlags.length,
      open: 0,
      contacted: 0,
      enrolled: 0,
      declined: 0,
      deferred: 0,
      followUpsDueToday: 0,
    };

    const today = new Date().toISOString().split("T")[0];

    for (const flag of transformedFlags) {
      const commission = getCommission({
        commission_amount: flag.commissionAmount,
        plan_category: flag.planCategory,
        current_premium: flag.currentPremium,
        is_new_enrollment: flag.isNewEnrollment,
      });

      const status = flag.status || "open";
      const priority = flag.priority;

      // Commission by priority (only for unresolved/active flags)
      if (status !== "enrolled" && status !== "declined") {
        commissionSummary.totalAtRisk += commission;
        if (priority === 1) commissionSummary.byPriority.urgent += commission;
        else if (priority === 2) commissionSummary.byPriority.high += commission;
        else if (priority === 3) commissionSummary.byPriority.medium += commission;
        else commissionSummary.byPriority.low += commission;
      }

      // Commission by status
      if (status === "open") commissionSummary.byStatus.open += commission;
      else if (status === "contacted") commissionSummary.byStatus.contacted += commission;
      else if (status === "enrolled") {
        commissionSummary.totalSaved += commission;
        commissionSummary.byStatus.enrolled += commission;
      }
      else if (status === "declined") commissionSummary.byStatus.declined += commission;
      else if (status === "deferred") commissionSummary.byStatus.deferred += commission;

      // Progress counts
      if (status === "open") progressSummary.open++;
      else if (status === "contacted") progressSummary.contacted++;
      else if (status === "enrolled") progressSummary.enrolled++;
      else if (status === "declined") progressSummary.declined++;
      else if (status === "deferred") progressSummary.deferred++;

      // Follow-ups due today
      if (flag.followUpDate && flag.followUpDate <= today && status !== "enrolled" && status !== "declined") {
        progressSummary.followUpsDueToday++;
      }
    }

    return NextResponse.json({
      flags: transformedFlags,
      summary,
      commissionSummary,
      progressSummary,
    });
  } catch (error) {
    console.error("Error fetching danger flags:", error);
    return NextResponse.json(
      { error: "Failed to fetch danger flags" },
      { status: 500 }
    );
  }
}
