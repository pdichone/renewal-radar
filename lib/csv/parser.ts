import Papa from "papaparse";
import { z } from "zod";
import type { CSVClientRow, PlanCategory } from "@/types";

// Schema for validating CSV rows (after normalization)
export const csvRowSchema = z.object({
  name: z.string().min(1, "Name is required"),
  county: z.string().min(1, "County is required"),
  state: z.enum(["WA", "ID", "OR"], {
    message: "State must be WA, ID, or OR",
  }),
  carrier: z.string().min(1, "Carrier is required"),
  plan_name: z.string().min(1, "Plan name is required"),
  premium: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  zip_code: z.string().optional(),
  // New fields
  dob: z.string().optional(), // Date of birth
  plan_type: z.enum(["ACA", "Medicare"]).optional(),
});

export interface ParsedCSVResult {
  success: boolean;
  data: CSVClientRow[];
  errors: {
    row: number;
    message: string;
  }[];
  totalRows: number;
  validRows: number;
}

// Map carrier names to our internal format
const CARRIER_MAP: Record<string, string> = {
  aetna: "aetna",
  humana: "humana",
  uhc: "uhc",
  united: "uhc",
  unitedhealthcare: "uhc",
  "united healthcare": "uhc",
  cigna: "cigna",
};

function normalizeCarrier(carrier: string): string {
  const normalized = carrier.toLowerCase().trim();
  return CARRIER_MAP[normalized] || normalized;
}

// Map county names to FIPS codes
const COUNTY_FIPS: Record<string, Record<string, string>> = {
  WA: {
    king: "53033",
    spokane: "53063",
    pierce: "53053",
    snohomish: "53061",
    clark: "53011",
  },
  ID: {
    ada: "16001",
    canyon: "16027",
    kootenai: "16055",
    bannock: "16005",
    bonneville: "16019",
  },
  OR: {
    multnomah: "41051",
    washington: "41067",
    clackamas: "41005",
    lane: "41039",
    marion: "41047",
  },
};

export function getCountyFips(state: string, county: string): string | null {
  const stateCounties = COUNTY_FIPS[state.toUpperCase()];
  if (!stateCounties) return null;
  return stateCounties[county.toLowerCase().trim()] || null;
}

export function parseCSV(fileContent: string): Promise<ParsedCSVResult> {
  return new Promise((resolve) => {
    const errors: { row: number; message: string }[] = [];
    const validData: CSVClientRow[] = [];

    Papa.parse<Record<string, string>>(fileContent, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.toLowerCase().trim().replace(/\s+/g, "_"),
      complete: (results) => {
        const totalRows = results.data.length;

        results.data.forEach((row, index) => {
          // Handle name: either single "name" field or "first_name" + "last_name"
          let name = row.name?.trim() || "";
          if (!name && (row.first_name || row.last_name)) {
            const firstName = row.first_name?.trim() || "";
            const lastName = row.last_name?.trim() || "";
            name = `${firstName} ${lastName}`.trim();
          }

          // Handle premium: either "premium" or "current_premium"
          const premium = row.premium?.trim() || row.current_premium?.trim() || undefined;

          // Handle plan_type: normalize to "ACA" or "Medicare"
          let planType: "ACA" | "Medicare" | undefined = undefined;
          const rawPlanType = row.plan_type?.trim().toLowerCase();
          if (rawPlanType === "aca" || rawPlanType === "marketplace") {
            planType = "ACA";
          } else if (rawPlanType === "medicare" || rawPlanType === "ma" || rawPlanType === "medicare advantage") {
            planType = "Medicare";
          }

          // Normalize the row data
          const normalizedRow = {
            name,
            county: row.county?.trim() || "",
            state: row.state?.trim().toUpperCase() || "",
            carrier: normalizeCarrier(row.carrier || ""),
            plan_name: row.plan_name?.trim() || "",
            premium,
            email: row.email?.trim() || undefined,
            phone: row.phone?.trim() || undefined,
            zip_code: row.zip_code?.trim() || undefined,
            dob: row.dob?.trim() || undefined,
            plan_type: planType,
          };

          // Validate the row
          const validation = csvRowSchema.safeParse(normalizedRow);

          if (validation.success) {
            validData.push(validation.data);
          } else {
            const errorMessages = validation.error.issues
              .map((e) => `${e.path.join(".")}: ${e.message}`)
              .join(", ");
            errors.push({
              row: index + 2, // +2 for header row and 0-indexing
              message: errorMessages,
            });
          }
        });

        resolve({
          success: errors.length === 0,
          data: validData,
          errors,
          totalRows,
          validRows: validData.length,
        });
      },
      error: (error: Error) => {
        resolve({
          success: false,
          data: [],
          errors: [{ row: 0, message: error.message }],
          totalRows: 0,
          validRows: 0,
        });
      },
    });
  });
}

// Generate CSV template (new format with first_name, last_name, dob, plan_type)
export function generateCSVTemplate(): string {
  const headers = [
    "first_name",
    "last_name",
    "dob",
    "email",
    "phone",
    "state",
    "county",
    "plan_type",
    "carrier",
    "plan_name",
    "current_premium",
  ];
  const sampleRows = [
    ["John", "Smith", "1955-03-15", "john@example.com", "509-555-1234", "WA", "King", "Medicare", "Aetna", "Aetna Medicare Value Plus", "0.00"],
    ["Jane", "Doe", "1985-07-22", "jane@example.com", "206-555-5678", "WA", "King", "ACA", "Premera", "Premera Blue Cross Silver", "530.00"],
  ];
  return [headers.join(","), ...sampleRows.map(row => row.join(","))].join("\n");
}
