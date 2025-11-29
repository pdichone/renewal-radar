// Re-export all types
export * from "./danger";

// State type
export type State = "WA" | "ID" | "OR";

// Carrier type
export type Carrier = "aetna" | "humana" | "uhc" | "cigna";

// Carrier display names
export const CARRIER_NAMES: Record<Carrier, string> = {
  aetna: "Aetna",
  humana: "Humana",
  uhc: "UnitedHealthcare",
  cigna: "Cigna",
};

// State display names
export const STATE_NAMES: Record<State, string> = {
  WA: "Washington",
  ID: "Idaho",
  OR: "Oregon",
};

// Metal levels
export type MetalLevel = "bronze" | "silver" | "gold" | "platinum" | "catastrophic";

// Plan types
export type PlanType = "HMO" | "PPO" | "EPO" | "POS";

// Plan category type (ACA for under-65, Medicare for 65+)
export type PlanCategory = "ACA" | "Medicare";

// CSV upload template row (supports both old and new format)
export interface CSVClientRow {
  name: string; // Combined from first_name + last_name if separate
  county: string;
  state: string;
  carrier: string;
  plan_name: string;
  premium?: string;
  email?: string;
  phone?: string;
  zip_code?: string;
  // New fields
  dob?: string; // Date of birth (YYYY-MM-DD)
  plan_type?: PlanCategory; // ACA or Medicare
}
