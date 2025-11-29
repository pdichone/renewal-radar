import { NextRequest, NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";

// GET /api/danger/[id] - Get single danger flag
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const supabase = getDb();

    const { data: flag, error } = await supabase
      .from(TABLES.DANGER_FLAGS)
      .select("*")
      .eq("id", id)
      .single();

    if (error || !flag) {
      return NextResponse.json(
        { error: "Danger flag not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(flag);
  } catch (error) {
    console.error("Error fetching danger flag:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// PATCH /api/danger/[id] - Update danger flag status, follow-up date, notes
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json();
    const { status, follow_up_date, resolution_notes, is_resolved } = body;

    // Validate status if provided
    const validStatuses = ["open", "contacted", "enrolled", "declined", "deferred"];
    if (status && !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` },
        { status: 400 }
      );
    }

    const supabase = getDb();

    // Build update object
    const updates: Record<string, unknown> = {};
    if (status !== undefined) updates.status = status;
    if (follow_up_date !== undefined) updates.follow_up_date = follow_up_date;
    if (resolution_notes !== undefined) updates.resolution_notes = resolution_notes;
    if (is_resolved !== undefined) {
      updates.is_resolved = is_resolved;
      if (is_resolved) {
        updates.resolved_at = new Date().toISOString();
      }
    }

    // Auto-resolve when status is enrolled or declined
    if (status === "enrolled" || status === "declined") {
      updates.is_resolved = true;
      updates.resolved_at = new Date().toISOString();
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid fields to update" },
        { status: 400 }
      );
    }

    const { data: flag, error } = await supabase
      .from(TABLES.DANGER_FLAGS)
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("Error updating danger flag:", error);
      return NextResponse.json(
        { error: "Failed to update danger flag" },
        { status: 500 }
      );
    }

    if (!flag) {
      return NextResponse.json(
        { error: "Danger flag not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(flag);
  } catch (error) {
    console.error("Error in danger PATCH:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
