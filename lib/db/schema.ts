import {
  pgTable,
  text,
  varchar,
  decimal,
  integer,
  timestamp,
  boolean,
  pgEnum,
  uuid,
} from "drizzle-orm/pg-core";

// Enums - prefixed with rr_ for RenewalRadar
export const stateEnum = pgEnum("rr_state", ["WA", "ID", "OR"]);
export const carrierEnum = pgEnum("rr_carrier", ["aetna", "humana", "uhc", "cigna"]);
export const dangerTypeEnum = pgEnum("rr_danger_type", [
  "discontinued",
  "premium_hike",
  "county_exit",
  "terminated",           // Plan terminated (from crosswalk) - ORPHANED
  "crosswalked",          // Auto-enrolled in different plan
  "service_area_reduction", // Service area reduced
]);
export const planStatusEnum = pgEnum("rr_plan_status", [
  "active",
  "discontinued",
  "suspended",
]);

// Plans table - carrier plan library
export const plans = pgTable("rr_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  externalId: varchar("external_id", { length: 20 }).notNull(),
  planName: varchar("plan_name", { length: 255 }).notNull(),
  carrier: carrierEnum("carrier").notNull(),
  planType: varchar("plan_type", { length: 50 }),
  metalLevel: varchar("metal_level", { length: 20 }),

  // Pricing
  monthlyPremium: decimal("monthly_premium", { precision: 10, scale: 2 }),
  previousYearPremium: decimal("previous_year_premium", {
    precision: 10,
    scale: 2,
  }),
  premiumChangePercent: decimal("premium_change_percent", {
    precision: 5,
    scale: 2,
  }),

  // Status
  status: planStatusEnum("status").default("active"),
  planYear: integer("plan_year").notNull(),

  // Timestamps
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Plan service areas - which counties a plan serves
export const planServiceAreas = pgTable("rr_plan_service_areas", {
  id: uuid("id").defaultRandom().primaryKey(),
  planId: uuid("plan_id")
    .references(() => plans.id)
    .notNull(),
  state: stateEnum("state").notNull(),
  countyFips: varchar("county_fips", { length: 5 }).notNull(),
  countyName: varchar("county_name", { length: 100 }).notNull(),
  isActive: boolean("is_active").default(true),
  planYear: integer("plan_year").notNull(),
});

// Clients table - broker's client list
export const clients = pgTable("rr_clients", {
  id: uuid("id").defaultRandom().primaryKey(),

  // Basic info
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 20 }),

  // Location
  state: stateEnum("state").notNull(),
  countyFips: varchar("county_fips", { length: 5 }).notNull(),
  countyName: varchar("county_name", { length: 100 }),
  zipCode: varchar("zip_code", { length: 10 }),

  // Current plan info
  carrier: carrierEnum("carrier").notNull(),
  planName: varchar("plan_name", { length: 255 }).notNull(),
  planId: uuid("plan_id").references(() => plans.id),
  currentPremium: decimal("current_premium", { precision: 10, scale: 2 }),
  renewalDate: timestamp("renewal_date"),

  // Import tracking
  importBatchId: uuid("import_batch_id"),
  importedAt: timestamp("imported_at"),

  // Analysis tracking (version-based)
  analyzedWithDataVersion: varchar("analyzed_with_data_version", { length: 50 }), // CMS data version when analyzed

  // Timestamps
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Danger flags - issues detected for clients
export const dangerFlags = pgTable("rr_danger_flags", {
  id: uuid("id").defaultRandom().primaryKey(),
  clientId: uuid("client_id")
    .references(() => clients.id)
    .notNull(),
  planId: uuid("plan_id").references(() => plans.id),

  // Danger details
  dangerType: dangerTypeEnum("danger_type").notNull(),
  severity: integer("severity").default(1), // 1-3 scale
  priority: integer("priority").default(3), // 1-5 scale: 1=URGENT, 2=HIGH, 3=MEDIUM, 4=LOW, 5=SKIP

  // Specifics
  description: text("description").notNull(),
  previousValue: varchar("previous_value", { length: 100 }),
  newValue: varchar("new_value", { length: 100 }),
  percentChange: decimal("percent_change", { precision: 5, scale: 2 }),
  crosswalkedTo: varchar("crosswalked_to", { length: 255 }), // New plan name if crosswalked

  // Status
  isResolved: boolean("is_resolved").default(false),
  resolvedAt: timestamp("resolved_at"),

  // Timestamps
  detectedAt: timestamp("detected_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Import batches - track CSV uploads
export const importBatches = pgTable("rr_import_batches", {
  id: uuid("id").defaultRandom().primaryKey(),
  fileName: varchar("file_name", { length: 255 }),
  totalRows: integer("total_rows"),
  successfulRows: integer("successful_rows"),
  failedRows: integer("failed_rows"),
  status: varchar("status", { length: 20 }).default("pending"),
  errorLog: text("error_log"),
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

// Type exports for use in application
export type Plan = typeof plans.$inferSelect;
export type NewPlan = typeof plans.$inferInsert;
export type Client = typeof clients.$inferSelect;
export type NewClient = typeof clients.$inferInsert;
export type DangerFlag = typeof dangerFlags.$inferSelect;
export type NewDangerFlag = typeof dangerFlags.$inferInsert;
export type ImportBatch = typeof importBatches.$inferSelect;
export type PlanServiceArea = typeof planServiceAreas.$inferSelect;
