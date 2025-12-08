import { createClient } from "@supabase/supabase-js";

// Server-side client with service role key (for API routes)
export function createServerClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error("Missing Supabase environment variables");
  }

  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// Client-side client with anon key (for browser)
export function createBrowserClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Missing Supabase environment variables");
  }

  return createClient(supabaseUrl, supabaseAnonKey);
}

// Type definitions matching our schema

export interface Issuer {
  id: string;
  issuer_id: string;
  issuer_name: string;
  short_code: string;
  state: string;
  created_at: string;
}

export interface Plan {
  id: string;
  external_id: string;
  plan_name: string;
  carrier: string; // Now flexible - any carrier name
  plan_type: string | null;
  metal_level: string | null;
  monthly_premium: number | null;
  previous_year_premium: number | null;
  premium_change_percent: number | null;
  status: "active" | "discontinued" | "suspended";
  plan_year: number;
  // New fields for real data
  issuer_id: string | null;
  hios_plan_id: string | null;
  rating_area: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlanServiceArea {
  id: string;
  plan_id: string;
  state: string; // Now flexible - any 2-letter state code
  county_fips: string;
  county_name: string;
  is_active: boolean;
  plan_year: number;
  service_area_id: string | null;
}

export interface Client {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  state: string; // Now flexible - any 2-letter state code
  county_fips: string;
  county_name: string | null;
  zip_code: string | null;
  carrier: string; // Now flexible - any carrier name
  plan_name: string;
  plan_id: string | null;
  current_premium: number | null;
  renewal_date: string | null;
  import_batch_id: string | null;
  imported_at: string | null;
  created_at: string;
  updated_at: string;
  // New fields
  dob: string | null; // Date of birth (YYYY-MM-DD)
  plan_category: "ACA" | "Medicare" | null; // Plan type category
  // CRM fields
  commission_amount: number | null; // Editable by broker (null = use calculated default)
  is_new_enrollment: boolean;
  // Analysis tracking (version-based)
  analyzed_with_data_version: string | null; // CMS data version when analyzed (from metadata.json lastUpdated)
}

export interface DangerFlag {
  id: string;
  client_id: string;
  plan_id: string | null;
  danger_type: "discontinued" | "premium_hike" | "county_exit" | "terminated" | "crosswalked" | "service_area_reduction";
  severity: number;
  priority: number; // 1-5: 1=URGENT, 2=HIGH, 3=MEDIUM, 4=LOW, 5=SKIP
  description: string;
  previous_value: string | null;
  new_value: string | null;
  percent_change: number | null;
  crosswalked_to: string | null; // New plan name if crosswalked
  is_resolved: boolean;
  resolved_at: string | null;
  detected_at: string;
  created_at: string;
  // CRM fields
  status: "open" | "contacted" | "enrolled" | "declined" | "deferred";
  follow_up_date: string | null;
  resolution_notes: string | null;
}

export interface ImportBatch {
  id: string;
  file_name: string | null;
  total_rows: number | null;
  successful_rows: number | null;
  failed_rows: number | null;
  status: string;
  error_log: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ClientActivity {
  id: string;
  client_id: string;
  activity_type: "note" | "call" | "email" | "enrolled" | "declined";
  content: string;
  created_at: string;
}
