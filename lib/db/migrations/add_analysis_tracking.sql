-- Migration: Add analysis tracking fields to clients table
-- Run this in your Supabase SQL Editor

-- Add last_analyzed_at column
ALTER TABLE rr_clients
ADD COLUMN IF NOT EXISTS last_analyzed_at TIMESTAMP;

-- Add analysis_type column ('fast' = rule-based, 'full' = AI-powered)
ALTER TABLE rr_clients
ADD COLUMN IF NOT EXISTS analysis_type VARCHAR(20);

-- Create index for efficient querying of unanalyzed or stale clients
CREATE INDEX IF NOT EXISTS idx_clients_last_analyzed
ON rr_clients(last_analyzed_at);

-- Optional: Update existing clients to mark them as needing analysis
-- UPDATE rr_clients SET last_analyzed_at = NULL WHERE last_analyzed_at IS NULL;

COMMENT ON COLUMN rr_clients.last_analyzed_at IS 'Timestamp of when this client was last analyzed for risks';
COMMENT ON COLUMN rr_clients.analysis_type IS 'Type of last analysis: fast (rule-based) or full (AI-powered)';
