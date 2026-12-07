-- Run this file first, on its own, then 20261207_authorizenet_platform.sql.
-- PostgreSQL cannot use a new enum value in the same transaction that adds it.
-- Do not apply this to production until it has been reviewed.

ALTER TYPE subscription_plan ADD VALUE IF NOT EXISTS 'growth';
ALTER TYPE subscription_plan ADD VALUE IF NOT EXISTS 'expanded';
ALTER TYPE subscription_plan ADD VALUE IF NOT EXISTS 'custom';

ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'voided';
