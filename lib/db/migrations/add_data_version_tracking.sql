-- Migration: Add data version tracking to clients table
-- Run this in your Supabase SQL Editor
-- This replaces time-based analysis tracking with version-based tracking

-- Add analyzed_with_data_version column
-- Stores the metadata.json lastUpdated value when client was analyzed
ALTER TABLE rr_clients
ADD COLUMN IF NOT EXISTS analyzed_with_data_version VARCHAR(50);

-- Create index for efficient querying of stale clients
CREATE INDEX IF NOT EXISTS idx_clients_data_version
ON rr_clients(analyzed_with_data_version);

-- Add comments for documentation
COMMENT ON COLUMN rr_clients.analyzed_with_data_version IS 'CMS data version (from metadata.json lastUpdated) used when this client was last analyzed. NULL means never analyzed.';

-- Optional: Drop old columns if they exist (from previous time-based approach)
-- Uncomment these if you want to clean up:
-- ALTER TABLE rr_clients DROP COLUMN IF EXISTS last_analyzed_at;
-- ALTER TABLE rr_clients DROP COLUMN IF EXISTS analysis_type;
