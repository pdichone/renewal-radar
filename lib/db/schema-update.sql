-- RenewalRadar Schema Update: Real Carrier Support
-- Run this in your Supabase SQL Editor

-- Step 1: Add issuer_id and hios_plan_id to plans table
ALTER TABLE rr_plans ADD COLUMN IF NOT EXISTS issuer_id VARCHAR(10);
ALTER TABLE rr_plans ADD COLUMN IF NOT EXISTS hios_plan_id VARCHAR(20);
ALTER TABLE rr_plans ADD COLUMN IF NOT EXISTS rating_area VARCHAR(20);

-- Step 2: Change carrier column from enum to varchar for flexibility
-- This allows us to store real carrier names from any state
ALTER TABLE rr_plans ALTER COLUMN carrier TYPE VARCHAR(100) USING carrier::text;
ALTER TABLE rr_clients ALTER COLUMN carrier TYPE VARCHAR(100) USING carrier::text;

-- Step 3: Add service_area_id to plan_service_areas
ALTER TABLE rr_plan_service_areas ADD COLUMN IF NOT EXISTS service_area_id VARCHAR(20);

-- Step 4: Expand state to support any 2-letter code
ALTER TABLE rr_plan_service_areas ALTER COLUMN state TYPE VARCHAR(2) USING state::text;
ALTER TABLE rr_clients ALTER COLUMN state TYPE VARCHAR(2) USING state::text;

-- Step 5: Create issuers lookup table
CREATE TABLE IF NOT EXISTS rr_issuers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  issuer_id VARCHAR(10) NOT NULL UNIQUE,
  issuer_name VARCHAR(255) NOT NULL,
  short_code VARCHAR(50) NOT NULL,
  state VARCHAR(2) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Step 6: Create index on issuers
CREATE INDEX IF NOT EXISTS idx_issuers_state ON rr_issuers(state);
CREATE INDEX IF NOT EXISTS idx_issuers_issuer_id ON rr_issuers(issuer_id);

-- Step 7: Insert known WA issuers
INSERT INTO rr_issuers (issuer_id, issuer_name, short_code, state) VALUES
  ('18581', 'Community Health Plan of Washington', 'CHPW', 'WA'),
  ('23371', 'Kaiser Permanente', 'Kaiser', 'WA'),
  ('38498', 'LifeWise', 'LifeWise', 'WA'),
  ('33653', 'Premera Blue Cross', 'Premera', 'WA'),
  ('80473', 'Molina Healthcare', 'Molina', 'WA'),
  ('95185', 'Coordinated Care', 'Coordinated Care', 'WA'),
  ('15988', 'Dentegra', 'Dentegra', 'WA')
ON CONFLICT (issuer_id) DO UPDATE SET
  issuer_name = EXCLUDED.issuer_name,
  short_code = EXCLUDED.short_code;

-- Step 8: Create index on new plan columns
CREATE INDEX IF NOT EXISTS idx_plans_issuer_id ON rr_plans(issuer_id);
CREATE INDEX IF NOT EXISTS idx_plans_hios_plan_id ON rr_plans(hios_plan_id);

-- Step 9: Clear mock data (optional - uncomment if you want to start fresh)
-- DELETE FROM rr_danger_flags;
-- DELETE FROM rr_clients;
-- DELETE FROM rr_plan_service_areas;
-- DELETE FROM rr_plans;

-- ============================================
-- Step 10: Add new client fields (dob, plan_category)
-- Run this to support the updated CSV format
-- ============================================
ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS dob DATE;
ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS plan_category VARCHAR(20);

-- Create index for plan_category filtering
CREATE INDEX IF NOT EXISTS idx_clients_plan_category ON rr_clients(plan_category);

-- ============================================
-- Step 11: Add crosswalk support (priority, new danger types)
-- Run this to enable broker priority-based outreach
-- ============================================

-- Add new danger types to the enum
-- Note: PostgreSQL doesn't allow easy ALTER of enums in transactions
-- So we need to add them one by one
DO $$
BEGIN
    -- Add 'terminated' if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'terminated'
                   AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'rr_danger_type')) THEN
        ALTER TYPE rr_danger_type ADD VALUE 'terminated';
    END IF;

    -- Add 'crosswalked' if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'crosswalked'
                   AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'rr_danger_type')) THEN
        ALTER TYPE rr_danger_type ADD VALUE 'crosswalked';
    END IF;

    -- Add 'service_area_reduction' if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'service_area_reduction'
                   AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'rr_danger_type')) THEN
        ALTER TYPE rr_danger_type ADD VALUE 'service_area_reduction';
    END IF;
END $$;

-- Add priority column to danger_flags
-- Priority scale: 1=URGENT (terminated), 2=HIGH (crosswalked), 3=MEDIUM (premium/SAR), 4=LOW, 5=SKIP
ALTER TABLE rr_danger_flags ADD COLUMN IF NOT EXISTS priority INTEGER DEFAULT 3;

-- Add crosswalked_to column to store the new plan name when crosswalked
ALTER TABLE rr_danger_flags ADD COLUMN IF NOT EXISTS crosswalked_to VARCHAR(255);

-- Create index for priority-based sorting (brokers want to see urgent first)
CREATE INDEX IF NOT EXISTS idx_danger_flags_priority ON rr_danger_flags(priority);

-- Composite index for efficient filtered queries
CREATE INDEX IF NOT EXISTS idx_danger_flags_priority_resolved ON rr_danger_flags(priority, is_resolved);
