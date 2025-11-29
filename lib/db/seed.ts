import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { v4 as uuidv4 } from "uuid";

// Get environment variables
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Missing Supabase environment variables");
  console.log("Please set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Table names
const TABLES = {
  PLANS: "rr_plans",
  PLAN_SERVICE_AREAS: "rr_plan_service_areas",
  CLIENTS: "rr_clients",
  DANGER_FLAGS: "rr_danger_flags",
  IMPORT_BATCHES: "rr_import_batches",
};

// County data for WA, ID, OR
const COUNTIES = {
  WA: [
    { fips: "53033", name: "King" },
    { fips: "53063", name: "Spokane" },
    { fips: "53053", name: "Pierce" },
    { fips: "53061", name: "Snohomish" },
    { fips: "53011", name: "Clark" },
  ],
  ID: [
    { fips: "16001", name: "Ada" },
    { fips: "16027", name: "Canyon" },
    { fips: "16055", name: "Kootenai" },
    { fips: "16005", name: "Bannock" },
    { fips: "16019", name: "Bonneville" },
  ],
  OR: [
    { fips: "41051", name: "Multnomah" },
    { fips: "41067", name: "Washington" },
    { fips: "41005", name: "Clackamas" },
    { fips: "41039", name: "Lane" },
    { fips: "41047", name: "Marion" },
  ],
};

// Sample plans with varying statuses
const SAMPLE_PLANS = [
  // Aetna plans
  {
    carrier: "aetna" as const,
    plans: [
      { name: "Aetna CVS Health Silver", type: "HMO", metal: "Silver", premium: 450, status: "active" as const, change: 15 },
      { name: "Aetna CVS Health Gold", type: "HMO", metal: "Gold", premium: 580, status: "active" as const, change: 28 },
      { name: "Aetna Bronze Value", type: "EPO", metal: "Bronze", premium: 320, status: "discontinued" as const, change: 0 },
      { name: "Aetna Platinum Premier", type: "PPO", metal: "Platinum", premium: 720, status: "active" as const, change: 12 },
    ],
  },
  // Humana plans
  {
    carrier: "humana" as const,
    plans: [
      { name: "Humana Gold Plus", type: "HMO", metal: "Gold", premium: 520, status: "active" as const, change: 35 },
      { name: "Humana Silver Value", type: "EPO", metal: "Silver", premium: 410, status: "active" as const, change: 18 },
      { name: "Humana Bronze Pathway", type: "HMO", metal: "Bronze", premium: 290, status: "discontinued" as const, change: 0 },
      { name: "Humana Platinum Elite", type: "PPO", metal: "Platinum", premium: 680, status: "active" as const, change: 22 },
    ],
  },
  // UnitedHealthcare plans
  {
    carrier: "uhc" as const,
    plans: [
      { name: "UHC Choice Silver", type: "HMO", metal: "Silver", premium: 480, status: "active" as const, change: 25 },
      { name: "UHC Choice Gold", type: "HMO", metal: "Gold", premium: 590, status: "active" as const, change: 19 },
      { name: "UHC Bronze Basic", type: "EPO", metal: "Bronze", premium: 340, status: "active" as const, change: 42 },
      { name: "UHC Platinum Complete", type: "PPO", metal: "Platinum", premium: 750, status: "discontinued" as const, change: 0 },
    ],
  },
  // Cigna plans
  {
    carrier: "cigna" as const,
    plans: [
      { name: "Cigna Connect Silver", type: "EPO", metal: "Silver", premium: 430, status: "active" as const, change: 16 },
      { name: "Cigna Connect Gold", type: "EPO", metal: "Gold", premium: 550, status: "active" as const, change: 31 },
      { name: "Cigna Bronze Saver", type: "HMO", metal: "Bronze", premium: 310, status: "active" as const, change: 8 },
      { name: "Cigna Platinum Plus", type: "PPO", metal: "Platinum", premium: 700, status: "suspended" as const, change: 0 },
    ],
  },
];

// Sample client names
const CLIENT_NAMES = [
  "John Smith", "Jane Doe", "Robert Johnson", "Maria Garcia", "David Williams",
  "Sarah Brown", "Michael Davis", "Jennifer Miller", "James Wilson", "Linda Anderson",
  "William Taylor", "Elizabeth Thomas", "Richard Jackson", "Patricia White", "Joseph Harris",
  "Nancy Martin", "Charles Thompson", "Karen Robinson", "Daniel Clark", "Betty Lewis",
  "Matthew Walker", "Dorothy Hall", "Anthony Allen", "Sandra Young", "Mark King",
];

async function seed() {
  console.log("Seeding database...");

  // Clear existing data
  console.log("Clearing existing data...");
  await supabase.from(TABLES.DANGER_FLAGS).delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from(TABLES.CLIENTS).delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from(TABLES.PLAN_SERVICE_AREAS).delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await supabase.from(TABLES.PLANS).delete().neq("id", "00000000-0000-0000-0000-000000000000");

  // Insert plans
  console.log("Inserting plans...");
  const insertedPlans: { id: string; name: string; carrier: string; status: string; change: number }[] = [];

  for (const carrierData of SAMPLE_PLANS) {
    for (const plan of carrierData.plans) {
      const planId = uuidv4();
      const previousPremium = plan.status === "discontinued" ? plan.premium : plan.premium / (1 + plan.change / 100);

      const { error } = await supabase.from(TABLES.PLANS).insert({
        id: planId,
        external_id: `${carrierData.carrier.toUpperCase()}-${Math.random().toString(36).substring(7)}`,
        plan_name: plan.name,
        carrier: carrierData.carrier,
        plan_type: plan.type,
        metal_level: plan.metal,
        monthly_premium: plan.premium,
        previous_year_premium: previousPremium.toFixed(2),
        premium_change_percent: plan.change.toFixed(2),
        status: plan.status,
        plan_year: 2026,
      });

      if (error) {
        console.error(`Error inserting plan ${plan.name}:`, error);
        continue;
      }

      insertedPlans.push({
        id: planId,
        name: plan.name,
        carrier: carrierData.carrier,
        status: plan.status,
        change: plan.change,
      });

      // Insert service areas - some plans have county exits
      for (const state of Object.keys(COUNTIES) as Array<keyof typeof COUNTIES>) {
        for (const county of COUNTIES[state]) {
          // Simulate county exits - some plans don't serve all counties
          const isActive = !(
            plan.name.includes("Bronze") && county.name === "Spokane" // Bronze plans exiting Spokane
          );

          await supabase.from(TABLES.PLAN_SERVICE_AREAS).insert({
            plan_id: planId,
            state,
            county_fips: county.fips,
            county_name: county.name,
            is_active: isActive,
            plan_year: 2026,
          });
        }
      }
    }
  }

  console.log(`Inserted ${insertedPlans.length} plans`);

  // Insert sample clients
  console.log("Inserting sample clients...");
  const insertedClients: { id: string; name: string; planId: string }[] = [];

  for (let i = 0; i < CLIENT_NAMES.length; i++) {
    const clientId = uuidv4();
    const name = CLIENT_NAMES[i];

    // Assign random state and county
    const states = Object.keys(COUNTIES) as Array<keyof typeof COUNTIES>;
    const state = states[i % states.length];
    const county = COUNTIES[state][i % COUNTIES[state].length];

    // Assign random plan
    const plan = insertedPlans[i % insertedPlans.length];

    const { error } = await supabase.from(TABLES.CLIENTS).insert({
      id: clientId,
      name,
      email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
      state,
      county_fips: county.fips,
      county_name: county.name,
      carrier: plan.carrier,
      plan_name: plan.name,
      plan_id: plan.id,
      current_premium: (300 + Math.random() * 400).toFixed(2),
    });

    if (error) {
      console.error(`Error inserting client ${name}:`, error);
      continue;
    }

    insertedClients.push({ id: clientId, name, planId: plan.id });
  }

  console.log(`Inserted ${insertedClients.length} clients`);

  // Generate danger flags based on plan status and premium changes
  console.log("Generating danger flags...");
  let dangerCount = 0;

  for (const client of insertedClients) {
    const plan = insertedPlans.find((p) => p.id === client.planId);
    if (!plan) continue;

    // Check for discontinued plans
    if (plan.status === "discontinued") {
      const { error } = await supabase.from(TABLES.DANGER_FLAGS).insert({
        client_id: client.id,
        plan_id: plan.id,
        danger_type: "discontinued",
        severity: 3,
        description: `${plan.name} is no longer offered in 2026. Client needs to select a new plan.`,
      });
      if (!error) dangerCount++;
    }

    // Check for premium hikes
    if (plan.change > 20) {
      const severity = plan.change > 35 ? 3 : plan.change > 25 ? 2 : 1;
      const { error } = await supabase.from(TABLES.DANGER_FLAGS).insert({
        client_id: client.id,
        plan_id: plan.id,
        danger_type: "premium_hike",
        severity,
        description: `Premium increased by ${plan.change}% from 2025 to 2026.`,
        percent_change: plan.change,
      });
      if (!error) dangerCount++;
    }
  }

  console.log(`Generated ${dangerCount} danger flags`);
  console.log("Seeding complete!");
}

seed().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
