-- Phase 6C (rewards): the rewards catalog and redemptions (BQ-76: points are spent on
-- redeem). New tables only.

-- Never wait long for a lock or run away on a busy database (squawk rules).
SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "app"."reward_category" AS ENUM ('LEARN', 'ATTEND', 'CAREER', 'COMMUNITY');

-- CreateEnum
CREATE TYPE "app"."reward_kind" AS ENUM ('COURSE', 'TICKET', 'HIGHLIGHT', 'REPORT', 'COMMUNITY');

-- CreateEnum
CREATE TYPE "app"."redemption_status" AS ENUM ('PENDING_FULFILMENT', 'FULFILLED', 'CANCELLED');

-- CreateTable
CREATE TABLE "app"."rewards" (
    "id" UUID NOT NULL,
    "category" "app"."reward_category" NOT NULL,
    "kind" "app"."reward_kind" NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL DEFAULT '',
    "description_en" TEXT NOT NULL DEFAULT '',
    "description_ar" TEXT NOT NULL DEFAULT '',
    "cost" INTEGER NOT NULL,
    "benefits" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "steps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" TEXT NOT NULL DEFAULT '',
    "image_url" TEXT,
    "available" BOOLEAN NOT NULL DEFAULT false,
    "required_level" INTEGER,
    "stock" INTEGER,
    "partner" TEXT,
    "highlight_days" INTEGER,
    "created_by_staff_id" UUID,
    "updated_by_staff_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rewards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."redemptions" (
    "id" UUID NOT NULL,
    "reward_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "points_spent" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "valid_until" TIMESTAMPTZ(6),
    "status" "app"."redemption_status" NOT NULL DEFAULT 'PENDING_FULFILMENT',
    "ledger_entry_id" UUID NOT NULL,
    "fulfilled_at" TIMESTAMPTZ(6),
    "fulfilled_by_staff_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ix_rewards__category_cost" ON "app"."rewards"("category", "cost");

-- CreateIndex
CREATE INDEX "ix_redemptions__user_created_at" ON "app"."redemptions"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ix_redemptions__status_created_at" ON "app"."redemptions"("status", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_redemptions__code" ON "app"."redemptions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "uq_redemptions__ledger_entry_id" ON "app"."redemptions"("ledger_entry_id");

-- AddForeignKey
ALTER TABLE "app"."rewards" ADD CONSTRAINT "fk_rewards__created_by_staff_id" FOREIGN KEY ("created_by_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."rewards" ADD CONSTRAINT "fk_rewards__updated_by_staff_id" FOREIGN KEY ("updated_by_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."redemptions" ADD CONSTRAINT "fk_redemptions__reward_id" FOREIGN KEY ("reward_id") REFERENCES "app"."rewards"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."redemptions" ADD CONSTRAINT "fk_redemptions__user_id" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."redemptions" ADD CONSTRAINT "fk_redemptions__fulfilled_by_staff_id" FOREIGN KEY ("fulfilled_by_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- Checks the application relies on.
ALTER TABLE "app"."rewards"
  ADD CONSTRAINT ck_rewards__title_not_blank CHECK (btrim(title_en) <> ''),
  ADD CONSTRAINT ck_rewards__cost_positive CHECK (cost > 0),
  ADD CONSTRAINT ck_rewards__stock_not_negative CHECK (stock IS NULL OR stock >= 0),
  ADD CONSTRAINT ck_rewards__required_level_range CHECK (required_level IS NULL OR required_level BETWEEN 1 AND 4),
  ADD CONSTRAINT ck_rewards__highlight_days_positive CHECK (highlight_days IS NULL OR highlight_days > 0);

ALTER TABLE "app"."redemptions"
  ADD CONSTRAINT ck_redemptions__points_spent_positive CHECK (points_spent > 0),
  ADD CONSTRAINT ck_redemptions__fulfilled_has_time CHECK ((status = 'FULFILLED') = (fulfilled_at IS NOT NULL));

SELECT app.enable_rls('app.rewards');
SELECT app.enable_rls('app.redemptions');
