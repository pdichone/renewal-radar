import { NextRequest, NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const state = searchParams.get("state");

    const supabase = getDb();

    let query = supabase
      .from(TABLES.ISSUERS)
      .select("*")
      .order("issuer_name", { ascending: true });

    if (state) {
      query = query.eq("state", state);
    }

    const { data: issuers, error } = await query;

    if (error) throw error;

    return NextResponse.json(issuers || []);
  } catch (error) {
    console.error("Error fetching issuers:", error);
    return NextResponse.json(
      { error: "Failed to fetch issuers" },
      { status: 500 }
    );
  }
}
