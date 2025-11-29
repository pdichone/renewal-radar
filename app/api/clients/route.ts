import { NextRequest, NextResponse } from "next/server";
import { getDb, TABLES } from "@/lib/db";

export async function GET() {
  try {
    const supabase = getDb();

    // Get all clients
    const { data: allClients, error: clientsError } = await supabase
      .from(TABLES.CLIENTS)
      .select("*")
      .order("created_at", { ascending: true });

    if (clientsError) throw clientsError;

    // Get danger flags for all clients
    const { data: allFlags, error: flagsError } = await supabase
      .from(TABLES.DANGER_FLAGS)
      .select("client_id, severity");

    if (flagsError) throw flagsError;

    // Calculate danger counts for each client
    const clientsWithDangers = (allClients || []).map((client) => {
      const flags = allFlags?.filter((f) => f.client_id === client.id) || [];
      const hasHighSeverity = flags.some((f) => f.severity === 3);
      const hasMediumSeverity = flags.some((f) => f.severity === 2);

      return {
        ...client,
        dangerCount: flags.length,
        highestSeverity: hasHighSeverity ? 3 : hasMediumSeverity ? 2 : flags.length > 0 ? 1 : 0,
      };
    });

    return NextResponse.json(clientsWithDangers);
  } catch (error) {
    console.error("Error fetching clients:", error);
    return NextResponse.json(
      { error: "Failed to fetch clients" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const supabase = getDb();

    const { data: newClient, error } = await supabase
      .from(TABLES.CLIENTS)
      .insert({
        name: body.name,
        email: body.email,
        phone: body.phone,
        state: body.state,
        county_fips: body.countyFips,
        county_name: body.countyName,
        zip_code: body.zipCode,
        carrier: body.carrier,
        plan_name: body.planName,
        current_premium: body.currentPremium,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json(newClient, { status: 201 });
  } catch (error) {
    console.error("Error creating client:", error);
    return NextResponse.json(
      { error: "Failed to create client" },
      { status: 500 }
    );
  }
}
