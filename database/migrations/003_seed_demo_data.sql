-- ==============================================================================
-- HelpDeskOps AI — Migration 003: Synthetic Fictional Demo Dataset
-- Completely fictional demonstration records for Northstar Systems Inc.
-- Idempotent: safe to re-run without duplicating rows or overwriting live updates.
-- ==============================================================================

INSERT INTO employees (employee_id, display_name, department, employment_status, role, joining_date)
VALUES
    ('E101', 'Maya Lin',      'Finance',     'active', 'Senior Financial Analyst',  '2022-03-14'),
    ('E102', 'Jordan Patel',  'Engineering', 'active', 'Software Engineer II',      '2024-06-03'),
    ('E103', 'Elena Gomez',   'HR',          'active', 'People Operations Partner', '2021-09-20'),
    ('E104', 'David Kim',     'IT',          'active', 'Systems Administrator',     '2023-01-09'),
    ('E105', 'Priya Nair',    'Operations',  'active', 'Operations Coordinator',    '2025-02-17')
ON CONFLICT (employee_id) DO NOTHING;

-- Leave balances: E102 is explicitly seeded with 8 remaining annual leave days (22 - 14 = 8)
INSERT INTO leave_balances (employee_id, leave_type, allocated_days, used_days, remaining_days)
VALUES
    ('E101', 'annual',           22.00,  9.00, 13.00),
    ('E101', 'sick',             12.00,  2.00, 10.00),
    ('E101', 'floating_holiday',  2.00,  1.00,  1.00),

    ('E102', 'annual',           22.00, 14.00,  8.00),
    ('E102', 'sick',             12.00,  3.00,  9.00),
    ('E102', 'floating_holiday',  2.00,  0.00,  2.00),

    ('E103', 'annual',           22.00,  6.00, 16.00),
    ('E103', 'sick',             12.00,  1.00, 11.00),
    ('E103', 'floating_holiday',  2.00,  2.00,  0.00),

    ('E104', 'annual',           22.00, 11.50, 10.50),
    ('E104', 'sick',             12.00,  0.00, 12.00),
    ('E104', 'floating_holiday',  2.00,  1.00,  1.00),

    ('E105', 'annual',           22.00,  4.00, 18.00),
    ('E105', 'sick',             12.00,  1.00, 11.00),
    ('E105', 'floating_holiday',  2.00,  0.00,  2.00)
ON CONFLICT (employee_id, leave_type) DO NOTHING;

-- Synthetic support tickets (fixed seed IDs using ON CONFLICT DO NOTHING so re-runs stay idempotent)
INSERT INTO support_tickets (ticket_id, employee_id, category, subject, description, priority, status, idempotency_key)
VALUES
    (
        'TKT-9001',
        'E101',
        'Access',
        'Finance reporting dashboard access',
        'Requesting read-only access to the Q4 expense variance dashboard for annual review.',
        'P3',
        'in_progress',
        'seed-e101-dashboard'
    ),
    (
        'TKT-9002',
        'E102',
        'VPN',
        'Intermittent VPN disconnects on home Wi-Fi',
        'Corporate WireGuard VPN disconnects roughly every 45 minutes while connected from home.',
        'P2',
        'in_progress',
        'seed-e102-vpn'
    ),
    (
        'TKT-9003',
        'E102',
        'Software',
        'License request for SQL profiling tool',
        'Requesting IT security review for a licensed database profiling utility for local dev.',
        'P4',
        'open',
        'seed-e102-software'
    ),
    (
        'TKT-9004',
        'E103',
        'Hardware',
        'External monitor replacement',
        'Assigned 27-inch monitor at desk 3B flickers intermittently when connected via USB-C.',
        'P3',
        'resolved',
        'seed-e103-monitor'
    )
ON CONFLICT (ticket_id) DO NOTHING;
