-- Saved reports: a staff member's named export requests, private to them.

-- CreateTable
CREATE TABLE "app"."saved_reports" (
    "id" UUID NOT NULL,
    "owner_staff_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "export" JSONB NOT NULL,
    "schedule" TEXT,
    "last_run_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "saved_reports_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "ix_saved_reports__owner_created" ON "app"."saved_reports"("owner_staff_id", "created_at" DESC);
-- AddForeignKey
ALTER TABLE "app"."saved_reports" ADD CONSTRAINT "fk_saved_reports__owner_staff_id" FOREIGN KEY ("owner_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- Checks
ALTER TABLE "app"."saved_reports"
  ADD CONSTRAINT ck_saved_reports__name CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  ADD CONSTRAINT ck_saved_reports__description CHECK (description IS NULL OR char_length(description) <= 280);

SELECT app.enable_rls('app.saved_reports');
