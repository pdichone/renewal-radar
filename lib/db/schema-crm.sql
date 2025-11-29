-- CRM-Lite Features Migration
-- Run this in Supabase SQL Editor

-- 1. Create client activity log table
CREATE TABLE IF NOT EXISTS rr_client_activity (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID REFERENCES rr_clients(id) ON DELETE CASCADE NOT NULL,
  activity_type VARCHAR(50) NOT NULL,  -- note, call, email, enrolled, declined
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_client_activity_client ON rr_client_activity(client_id);
CREATE INDEX IF NOT EXISTS idx_client_activity_created ON rr_client_activity(created_at DESC);

-- 2. Extend danger flags table with status tracking
ALTER TABLE rr_danger_flags ADD COLUMN IF NOT EXISTS
  status VARCHAR(20) DEFAULT 'open';  -- open, contacted, enrolled, declined, deferred

ALTER TABLE rr_danger_flags ADD COLUMN IF NOT EXISTS
  follow_up_date DATE;

ALTER TABLE rr_danger_flags ADD COLUMN IF NOT EXISTS
  resolution_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_danger_flags_status ON rr_danger_flags(status);
CREATE INDEX IF NOT EXISTS idx_danger_flags_follow_up ON rr_danger_flags(follow_up_date);

-- 3. Extend clients table with commission fields
ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS
  commission_amount DECIMAL(10,2);  -- Editable by broker (null = use calculated default)

ALTER TABLE rr_clients ADD COLUMN IF NOT EXISTS
  is_new_enrollment BOOLEAN DEFAULT TRUE;  -- For commission calculation

-- 4. Enable RLS policies for new table (if using RLS)
-- ALTER TABLE rr_client_activity ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Enable all access" ON rr_client_activity FOR ALL USING (true);
