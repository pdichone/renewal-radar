-- RenewalRadar Database Schema
-- Run this in your Supabase SQL Editor

-- Create custom types/enums
DO $$ BEGIN
    CREATE TYPE rr_state AS ENUM ('WA', 'ID', 'OR');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE rr_carrier AS ENUM ('aetna', 'humana', 'uhc', 'cigna');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE rr_danger_type AS ENUM ('discontinued', 'premium_hike', 'county_exit');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE rr_plan_status AS ENUM ('active', 'discontinued', 'suspended');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Plans table - carrier plan library
CREATE TABLE IF NOT EXISTS rr_plans (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    external_id VARCHAR(20) NOT NULL,
    plan_name VARCHAR(255) NOT NULL,
    carrier rr_carrier NOT NULL,
    plan_type VARCHAR(50),
    metal_level VARCHAR(20),
    monthly_premium DECIMAL(10, 2),
    previous_year_premium DECIMAL(10, 2),
    premium_change_percent DECIMAL(5, 2),
    status rr_plan_status DEFAULT 'active',
    plan_year INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Plan service areas - which counties a plan serves
CREATE TABLE IF NOT EXISTS rr_plan_service_areas (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    plan_id UUID REFERENCES rr_plans(id) ON DELETE CASCADE,
    state rr_state NOT NULL,
    county_fips VARCHAR(5) NOT NULL,
    county_name VARCHAR(100) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    plan_year INTEGER NOT NULL
);

-- Clients table - broker's client list
CREATE TABLE IF NOT EXISTS rr_clients (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(20),
    state rr_state NOT NULL,
    county_fips VARCHAR(5) NOT NULL,
    county_name VARCHAR(100),
    zip_code VARCHAR(10),
    carrier rr_carrier NOT NULL,
    plan_name VARCHAR(255) NOT NULL,
    plan_id UUID REFERENCES rr_plans(id) ON DELETE SET NULL,
    current_premium DECIMAL(10, 2),
    renewal_date TIMESTAMP,
    import_batch_id UUID,
    imported_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Danger flags - issues detected for clients
CREATE TABLE IF NOT EXISTS rr_danger_flags (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    client_id UUID REFERENCES rr_clients(id) ON DELETE CASCADE NOT NULL,
    plan_id UUID REFERENCES rr_plans(id) ON DELETE SET NULL,
    danger_type rr_danger_type NOT NULL,
    severity INTEGER DEFAULT 1,
    description TEXT NOT NULL,
    previous_value VARCHAR(100),
    new_value VARCHAR(100),
    percent_change DECIMAL(5, 2),
    is_resolved BOOLEAN DEFAULT FALSE,
    resolved_at TIMESTAMP,
    detected_at TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Import batches - track CSV uploads
CREATE TABLE IF NOT EXISTS rr_import_batches (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    file_name VARCHAR(255),
    total_rows INTEGER,
    successful_rows INTEGER,
    failed_rows INTEGER,
    status VARCHAR(20) DEFAULT 'pending',
    error_log TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_plans_carrier ON rr_plans(carrier);
CREATE INDEX IF NOT EXISTS idx_plans_status ON rr_plans(status);
CREATE INDEX IF NOT EXISTS idx_plans_year ON rr_plans(plan_year);

CREATE INDEX IF NOT EXISTS idx_plan_service_areas_plan ON rr_plan_service_areas(plan_id);
CREATE INDEX IF NOT EXISTS idx_plan_service_areas_state ON rr_plan_service_areas(state);
CREATE INDEX IF NOT EXISTS idx_plan_service_areas_county ON rr_plan_service_areas(county_fips);

CREATE INDEX IF NOT EXISTS idx_clients_state ON rr_clients(state);
CREATE INDEX IF NOT EXISTS idx_clients_carrier ON rr_clients(carrier);
CREATE INDEX IF NOT EXISTS idx_clients_plan ON rr_clients(plan_id);

CREATE INDEX IF NOT EXISTS idx_danger_flags_client ON rr_danger_flags(client_id);
CREATE INDEX IF NOT EXISTS idx_danger_flags_type ON rr_danger_flags(danger_type);
CREATE INDEX IF NOT EXISTS idx_danger_flags_resolved ON rr_danger_flags(is_resolved);

-- Enable Row Level Security (optional - you can configure this later)
-- ALTER TABLE rr_plans ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE rr_plan_service_areas ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE rr_clients ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE rr_danger_flags ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE rr_import_batches ENABLE ROW LEVEL SECURITY;
