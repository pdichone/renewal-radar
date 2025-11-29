import { createServerClient, type Plan, type Client, type DangerFlag, type ImportBatch, type PlanServiceArea, type Issuer, type ClientActivity } from "@/lib/supabase/client";

// Re-export types
export type { Plan, Client, DangerFlag, ImportBatch, PlanServiceArea, Issuer, ClientActivity };

// Get Supabase client
export function getDb() {
  return createServerClient();
}

// Convenience alias
export const db = {
  get supabase() {
    return createServerClient();
  }
};

// Table names
export const TABLES = {
  PLANS: "rr_plans",
  PLAN_SERVICE_AREAS: "rr_plan_service_areas",
  CLIENTS: "rr_clients",
  DANGER_FLAGS: "rr_danger_flags",
  IMPORT_BATCHES: "rr_import_batches",
  ISSUERS: "rr_issuers",
  CLIENT_ACTIVITY: "rr_client_activity",
} as const;

// Type for insert operations (omit auto-generated fields)
export type NewPlan = Omit<Plan, "id" | "created_at" | "updated_at">;
export type NewClient = Omit<Client, "id" | "created_at" | "updated_at">;
export type NewDangerFlag = Omit<DangerFlag, "id" | "detected_at" | "created_at">;
export type NewImportBatch = Omit<ImportBatch, "id" | "created_at">;
export type NewPlanServiceArea = Omit<PlanServiceArea, "id">;
export type NewClientActivity = Omit<ClientActivity, "id" | "created_at">;
