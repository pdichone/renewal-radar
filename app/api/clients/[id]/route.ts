import { NextRequest, NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";

// GET /api/clients/[id] - Get single client
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const supabase = getDb();

    const { data: client, error } = await supabase
      .from(TABLES.CLIENTS)
      .select("*")
      .eq("id", id)
      .single();

    if (error || !client) {
      return NextResponse.json(
        { error: "Client not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(client);
  } catch (error) {
    console.error("Error fetching client:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// PATCH /api/clients/[id] - Update client fields (commission, etc.)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json();
    const { commission_amount, is_new_enrollment, name, email, phone } = body;

    const supabase = getDb();

    // Build update object - only include fields that are provided
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (commission_amount !== undefined) {
      // Allow null to reset to calculated default
      updates.commission_amount = commission_amount;
    }
    if (is_new_enrollment !== undefined) {
      updates.is_new_enrollment = is_new_enrollment;
    }
    if (name !== undefined) {
      updates.name = name;
    }
    if (email !== undefined) {
      updates.email = email;
    }
    if (phone !== undefined) {
      updates.phone = phone;
    }

    const { data: client, error } = await supabase
      .from(TABLES.CLIENTS)
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("Error updating client:", error);
      return NextResponse.json(
        { error: "Failed to update client" },
        { status: 500 }
      );
    }

    if (!client) {
      return NextResponse.json(
        { error: "Client not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(client);
  } catch (error) {
    console.error("Error in client PATCH:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
