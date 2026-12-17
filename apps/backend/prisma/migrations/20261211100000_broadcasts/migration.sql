-- Broadcasts: messages the team sends to members picked by audience rules. Delivery goes
-- through notifications (outbox), so quiet hours and preferences apply as usual.

-- CreateEnum
CREATE TYPE "app"."broadcast_status" AS ENUM ('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'CANCELLED');
-- CreateEnum
CREATE TYPE "app"."broadcast_channel" AS ENUM ('PUSH', 'EMAIL', 'IN_APP');
-- CreateTable
CREATE TABLE "app"."broadcasts" (
    "id" UUID NOT NULL,
    "title_en" TEXT NOT NULL DEFAULT '',
    "title_ar" TEXT NOT NULL DEFAULT '',
    "body_en" TEXT NOT NULL DEFAULT '',
    "body_ar" TEXT NOT NULL DEFAULT '',
    "channels" "app"."broadcast_channel"[],
    "audience" JSONB NOT NULL DEFAULT '{"match": "ALL", "rules": []}',
    "marketing" BOOLEAN NOT NULL DEFAULT false,
    "status" "app"."broadcast_status" NOT NULL DEFAULT 'DRAFT',
    "estimated_reach" INTEGER NOT NULL DEFAULT 0,
    "scheduled_at" TIMESTAMPTZ(6),
    "sent_at" TIMESTAMPTZ(6),
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "cancelled_at" TIMESTAMPTZ(6),
    "created_by_staff_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "broadcasts_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "ix_broadcasts__status_scheduled_at" ON "app"."broadcasts"("status", "scheduled_at");
-- CreateIndex
CREATE INDEX "ix_broadcasts__created_at" ON "app"."broadcasts"("created_at" DESC);
-- AddForeignKey
ALTER TABLE "app"."broadcasts" ADD CONSTRAINT "fk_broadcasts__created_by_staff_id" FOREIGN KEY ("created_by_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Checks
ALTER TABLE "app"."broadcasts"
  ADD CONSTRAINT ck_broadcasts__title_length CHECK (char_length(title_en) <= 80 AND char_length(title_ar) <= 80),
  ADD CONSTRAINT ck_broadcasts__body_length CHECK (char_length(body_en) <= 500 AND char_length(body_ar) <= 500),
  ADD CONSTRAINT ck_broadcasts__counts CHECK (estimated_reach >= 0 AND sent_count >= 0),
  ADD CONSTRAINT ck_broadcasts__scheduled_has_time CHECK (status = 'DRAFT' OR status = 'CANCELLED' OR scheduled_at IS NOT NULL),
  ADD CONSTRAINT ck_broadcasts__sent_has_time CHECK ((status = 'SENT') = (sent_at IS NOT NULL)),
  ADD CONSTRAINT ck_broadcasts__cancelled_has_time CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL));

SELECT app.enable_rls('app.broadcasts');
