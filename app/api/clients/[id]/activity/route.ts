import { NextRequest, NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";

// GET /api/clients/[id]/activity - List activity for a client
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: clientId } = await params;

  try {
    const supabase = getDb();

    const { data: activities, error } = await supabase
      .from(TABLES.CLIENT_ACTIVITY)
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching activities:", error);
      return NextResponse.json(
        { error: "Failed to fetch activities" },
        { status: 500 }
      );
    }

    return NextResponse.json(activities || []);
  } catch (error) {
    console.error("Error in activity GET:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// POST /api/clients/[id]/activity - Add new activity
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: clientId } = await params;

  try {
    const body = await request.json();
    const { activity_type, content } = body;

    if (!activity_type || !content) {
      return NextResponse.json(
        { error: "activity_type and content are required" },
        { status: 400 }
      );
    }

    const validTypes = ["note", "call", "email", "enrolled", "declined"];
    if (!validTypes.includes(activity_type)) {
      return NextResponse.json(
        { error: `Invalid activity_type. Must be one of: ${validTypes.join(", ")}` },
        { status: 400 }
      );
    }

    const supabase = getDb();

    // Verify client exists
    const { data: client, error: clientError } = await supabase
      .from(TABLES.CLIENTS)
      .select("id")
      .eq("id", clientId)
      .single();

    if (clientError || !client) {
      return NextResponse.json(
        { error: "Client not found" },
        { status: 404 }
      );
    }

    // Insert activity
    const { data: activity, error: insertError } = await supabase
      .from(TABLES.CLIENT_ACTIVITY)
      .insert({
        client_id: clientId,
        activity_type,
        content,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Error inserting activity:", insertError);
      return NextResponse.json(
        { error: "Failed to create activity" },
        { status: 500 }
      );
    }

    return NextResponse.json(activity, { status: 201 });
  } catch (error) {
    console.error("Error in activity POST:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
