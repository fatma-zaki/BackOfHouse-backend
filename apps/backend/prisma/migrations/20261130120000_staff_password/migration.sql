-- Staff email and password sign-in, alongside Google Workspace. Nullable columns
-- only (expand): a staff account without a password signs in with Google.

-- Never wait long for a lock or run away on a busy database (squawk rules).
SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- AlterTable
ALTER TABLE "app"."staff_accounts" ADD COLUMN "password_hash" TEXT,
ADD COLUMN "password_changed_at" TIMESTAMPTZ(6);
