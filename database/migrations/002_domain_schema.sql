-- ==============================================================================
-- HelpDeskOps AI — Migration 002: Phase 3 Domain & Audit Schema
-- Safe, idempotent DDL applied to existing PostgreSQL volume without reset.
-- All identities and tickets are strictly fictional demonstration data.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
    version     TEXT PRIMARY KEY,
    checksum    TEXT NOT NULL,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Employees table (non-sensitive organizational fields only; no passwords/SSNs/personal emails)
CREATE TABLE IF NOT EXISTS employees (
    employee_id        TEXT PRIMARY KEY CHECK (employee_id ~ '^E[0-9]{3,6}$'),
    display_name       TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 120),
    department         TEXT NOT NULL CHECK (char_length(department) BETWEEN 2 AND 60),
    employment_status  TEXT NOT NULL CHECK (employment_status IN ('active', 'on_leave', 'inactive')),
    role               TEXT NOT NULL CHECK (char_length(role) BETWEEN 2 AND 100),
    joining_date       DATE NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_department ON employees (department);

-- Leave balances with strict non-negative and consistency constraints
CREATE TABLE IF NOT EXISTS leave_balances (
    employee_id     TEXT NOT NULL REFERENCES employees (employee_id) ON DELETE RESTRICT,
    leave_type      TEXT NOT NULL CHECK (leave_type IN ('annual', 'sick', 'floating_holiday')),
    allocated_days  NUMERIC(5, 2) NOT NULL CHECK (allocated_days >= 0),
    used_days       NUMERIC(5, 2) NOT NULL CHECK (used_days >= 0),
    remaining_days  NUMERIC(5, 2) NOT NULL CHECK (remaining_days >= 0),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (employee_id, leave_type),
    CONSTRAINT chk_leave_balance_consistent CHECK (remaining_days = allocated_days - used_days)
);

-- Sequence for human-friendly support ticket IDs (e.g., TKT-1001)
CREATE SEQUENCE IF NOT EXISTS support_ticket_id_seq START WITH 1001 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS support_tickets (
    ticket_id        TEXT PRIMARY KEY DEFAULT ('TKT-' || nextval('support_ticket_id_seq')::TEXT),
    employee_id      TEXT NOT NULL REFERENCES employees (employee_id) ON DELETE RESTRICT,
    category         TEXT NOT NULL CHECK (category IN ('IT', 'HR', 'Security', 'Access', 'Hardware', 'Software', 'VPN')),
    subject          TEXT NOT NULL CHECK (char_length(subject) BETWEEN 3 AND 160),
    description      TEXT NOT NULL CHECK (char_length(description) BETWEEN 5 AND 2000),
    priority         TEXT NOT NULL CHECK (priority IN ('P1', 'P2', 'P3', 'P4')),
    status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_on_requester', 'resolved', 'closed')),
    idempotency_key  TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_employee_created
    ON support_tickets (employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status
    ON support_tickets (status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_support_tickets_employee_idempotency
    ON support_tickets (employee_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- Sanitized agent execution audit records (no secrets, API keys, or raw sensitive query content)
CREATE TABLE IF NOT EXISTS agent_runs (
    run_id                    UUID PRIMARY KEY,
    request_id                TEXT NOT NULL,
    authorized_employee_id    TEXT NOT NULL REFERENCES employees (employee_id) ON DELETE RESTRICT,
    execution_status          TEXT NOT NULL CHECK (
        execution_status IN (
            'success',
            'unsupported',
            'out_of_scope_refusal',
            'security_refusal',
            'authorization_refusal',
            'clarification_required',
            'temporary_failure'
        )
    ),
    intent                    TEXT NOT NULL,
    selected_route            TEXT NOT NULL,
    guardrail_outcome         TEXT NOT NULL,
    generation_mode           TEXT NOT NULL,
    processing_ms             NUMERIC(10, 2) NOT NULL CHECK (processing_ms >= 0),
    started_at                TIMESTAMPTZ NOT NULL,
    completed_at              TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_employee_started
    ON agent_runs (authorized_employee_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_runs_route
    ON agent_runs (selected_route);
CREATE INDEX IF NOT EXISTS idx_agent_runs_status
    ON agent_runs (execution_status);

-- Sanitized MCP tool execution records (no raw payloads or credentials)
CREATE TABLE IF NOT EXISTS tool_executions (
    tool_call_id        UUID PRIMARY KEY,
    run_id              UUID NOT NULL REFERENCES agent_runs (run_id) ON DELETE CASCADE,
    tool_name           TEXT NOT NULL,
    execution_status    TEXT NOT NULL CHECK (execution_status IN ('ok', 'denied', 'validation_error', 'error')),
    execution_ms        NUMERIC(10, 2) NOT NULL CHECK (execution_ms >= 0),
    started_at          TIMESTAMPTZ NOT NULL,
    completed_at        TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tool_executions_run_id ON tool_executions (run_id);
CREATE INDEX IF NOT EXISTS idx_tool_executions_tool_name ON tool_executions (tool_name);

INSERT INTO platform_metadata (key, value)
VALUES ('schema_phase', 'phase-3-agent-mcp')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value,
    updated_at = NOW();
