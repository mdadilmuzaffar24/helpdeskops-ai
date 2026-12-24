-- ==============================================================================
-- HelpDeskOps AI — Phase 1 Database Bootstrap
-- Idempotent initialization run automatically by PostgreSQL on first volume init.
-- Domain tables (users, tickets, audit logs, etc.) are deferred to Phase 3.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS platform_metadata (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO platform_metadata (key, value)
VALUES
    ('platform_name', 'HelpDeskOps AI'),
    ('schema_phase', 'phase-1-foundation'),
    ('initialized_by', '001_init.sql')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value,
    updated_at = NOW();
