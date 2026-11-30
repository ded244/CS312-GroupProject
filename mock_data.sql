-- Demo data for users, accounts, and transactions

INSERT INTO users (user_id, "password", first_name, last_name)
VALUES
    ('admin', 'password', 'Admin', 'User'),
    ('john.doe', 'password', 'John', 'Doe'),
    ('riley.chen', 'password', 'Riley', 'Chen')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO accounts (
    account_number,
    routing_number,
    user_id,
    account_name,
    account_type,
    balance
)
VALUES
    ('0000000001', '000000001', 'admin', 'Checking', 'checking', 1250.00),
    ('0000000002', '000000001', 'admin', 'Rainy Day Savings', 'savings', 4800.50),
    ('0000000003', '000000001', 'john.doe', 'Main Checking', 'checking', 925.75)
ON CONFLICT (account_number, routing_number) DO NOTHING;

INSERT INTO transactions (
    account_number,
    routing_number,
    transaction_type,
    amount,
    location_of_purchase,
    category,
    transaction_date
)
SELECT
    seed.account_number,
    seed.routing_number,
    seed.transaction_type,
    seed.amount,
    seed.location_of_purchase,
    seed.category,
    seed.transaction_date
FROM (VALUES
    ('0000000001', '000000001', 'deposit', 1500.00, NULL, 'payroll', '2026-10-01 09:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 42.50, 'Sample Grocery Store', 'groceries', '2026-10-03 14:30:00+00'::timestamptz),
    ('0000000002', '000000001', 'deposit', 200.00, NULL, 'savings', '2026-10-05 10:00:00+00'::timestamptz),
    ('0000000003', '000000001', 'withdrawal', 18.25, 'Sample Coffee Shop', 'dining', '2026-10-06 08:15:00+00'::timestamptz)
) AS seed(
    account_number,
    routing_number,
    transaction_type,
    amount,
    location_of_purchase,
    category,
    transaction_date
)
WHERE NOT EXISTS (
    SELECT 1
    FROM transactions AS existing
    WHERE existing.account_number = seed.account_number
      AND existing.routing_number = seed.routing_number
      AND existing.transaction_type = seed.transaction_type
      AND existing.amount = seed.amount
      AND existing.transaction_date = seed.transaction_date
);

-- Phase 2: purchases with a place of purchase but no stored category.
-- The server categorizes these from location_of_purchase for spending insights.
INSERT INTO transactions (
    account_number,
    routing_number,
    transaction_type,
    amount,
    location_of_purchase,
    category,
    transaction_date
)
SELECT
    seed.account_number,
    seed.routing_number,
    seed.transaction_type,
    seed.amount,
    seed.location_of_purchase,
    NULL,
    seed.transaction_date
FROM (VALUES
    ('0000000001', '000000001', 'withdrawal', 64.18, 'Safeway', '2026-09-04 17:10:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 1100.00, 'Pine Ridge Apartments Rent', '2026-09-01 12:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 38.40, 'Shell Gas Station', '2026-09-12 08:45:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 15.99, 'Netflix', '2026-09-15 00:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 27.35, 'Downtown Pizza Co', '2026-09-20 19:30:00+00'::timestamptz),
    ('0000000001', '000000001', 'deposit', 1500.00, NULL, '2026-10-15 09:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 89.62, 'Whole Foods Market', '2026-10-11 16:20:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 74.10, 'APS Electric', '2026-10-14 10:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 6.45, 'Starbucks', '2026-10-18 07:55:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 129.99, 'Amazon', '2026-10-22 21:05:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 24.00, 'Harkins Movie Theater', '2026-10-25 20:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'deposit', 1500.00, NULL, '2026-11-01 09:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 1100.00, 'Pine Ridge Apartments Rent', '2026-11-01 12:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 52.77, 'Kroger', '2026-11-06 18:40:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 41.25, 'Chevron', '2026-11-09 09:15:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 18.60, 'Uber', '2026-11-13 23:10:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 33.90, 'Sushi Kitchen', '2026-11-19 19:00:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 22.48, 'CVS Pharmacy', '2026-11-21 15:30:00+00'::timestamptz),
    ('0000000001', '000000001', 'withdrawal', 58.00, 'Target', '2026-11-24 13:00:00+00'::timestamptz),
    ('0000000002', '000000001', 'withdrawal', 300.00, 'Southwest Airlines', '2026-11-10 11:00:00+00'::timestamptz),
    ('0000000003', '000000001', 'withdrawal', 47.12, 'Trader Joe''s', '2026-11-08 17:00:00+00'::timestamptz)
) AS seed(
    account_number,
    routing_number,
    transaction_type,
    amount,
    location_of_purchase,
    transaction_date
)
WHERE NOT EXISTS (
    SELECT 1
    FROM transactions AS existing
    WHERE existing.account_number = seed.account_number
      AND existing.routing_number = seed.routing_number
      AND existing.transaction_type = seed.transaction_type
      AND existing.amount = seed.amount
      AND existing.transaction_date = seed.transaction_date
);
