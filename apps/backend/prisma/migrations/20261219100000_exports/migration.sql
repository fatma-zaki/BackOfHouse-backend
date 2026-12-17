-- Exports: files built by the exports.process job (24 h download window) and recurring
-- scheduled exports (Asia/Riyadh times).

-- CreateEnum
CREATE TYPE "app"."export_status" AS ENUM ('QUEUED', 'PROCESSING', 'READY', 'FAILED', 'EXPIRED');
-- CreateEnum
CREATE TYPE "app"."export_file_format" AS ENUM ('CSV', 'XLSX', 'PDF');
-- CreateEnum
CREATE TYPE "app"."export_frequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'AFTER_EACH_EVENT');
-- CreateTable
CREATE TABLE "app"."data_exports" (
    "id" UUID NOT NULL,
    "requested_by_staff_id" UUID NOT NULL,
    "scheduled_export_id" UUID,
    "dataset" TEXT NOT NULL,
    "format" "app"."export_file_format" NOT NULL,
    "from_day" TEXT,
    "to_day" TEXT,
    "filters" JSONB NOT NULL DEFAULT '{}',
    "columns" TEXT[],
    "personal_data_included" BOOLEAN NOT NULL DEFAULT false,
    "status" "app"."export_status" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "row_count" INTEGER,
    "size_bytes" INTEGER,
    "bucket" TEXT,
    "path" TEXT,
    "file_name" TEXT,
    "last_error" TEXT,
    "ready_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "data_exports_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "app"."scheduled_exports" (
    "id" UUID NOT NULL,
    "owner_staff_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "export" JSONB NOT NULL,
    "frequency" "app"."export_frequency" NOT NULL,
    "day_of_week" INTEGER,
    "day_of_month" INTEGER,
    "time" TEXT NOT NULL,
    "recipients" TEXT[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_run_at" TIMESTAMPTZ(6),
    "next_run_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "scheduled_exports_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "ix_data_exports__status_created" ON "app"."data_exports"("status", "created_at");
-- CreateIndex
CREATE INDEX "ix_data_exports__requested_by_created" ON "app"."data_exports"("requested_by_staff_id", "created_at" DESC);
-- CreateIndex
CREATE INDEX "ix_data_exports__expires_at" ON "app"."data_exports"("expires_at");
-- CreateIndex
CREATE INDEX "ix_scheduled_exports__enabled_next_run" ON "app"."scheduled_exports"("enabled", "next_run_at");
-- AddForeignKey
ALTER TABLE "app"."data_exports" ADD CONSTRAINT "fk_data_exports__requested_by_staff_id" FOREIGN KEY ("requested_by_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."data_exports" ADD CONSTRAINT "fk_data_exports__scheduled_export_id" FOREIGN KEY ("scheduled_export_id") REFERENCES "app"."scheduled_exports"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."scheduled_exports" ADD CONSTRAINT "fk_scheduled_exports__owner_staff_id" FOREIGN KEY ("owner_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- Checks
ALTER TABLE "app"."data_exports"
  ADD CONSTRAINT ck_data_exports__ready_has_file CHECK (status <> 'READY' OR (path IS NOT NULL AND ready_at IS NOT NULL AND expires_at IS NOT NULL)),
  ADD CONSTRAINT ck_data_exports__counts CHECK ((row_count IS NULL OR row_count >= 0) AND (size_bytes IS NULL OR size_bytes >= 0));
ALTER TABLE "app"."scheduled_exports"
  ADD CONSTRAINT ck_scheduled_exports__name CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  ADD CONSTRAINT ck_scheduled_exports__time CHECK (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD CONSTRAINT ck_scheduled_exports__weekly_day CHECK ((frequency = 'WEEKLY') = (day_of_week IS NOT NULL) AND (day_of_week IS NULL OR day_of_week BETWEEN 0 AND 6)),
  ADD CONSTRAINT ck_scheduled_exports__monthly_day CHECK ((frequency = 'MONTHLY') = (day_of_month IS NOT NULL) AND (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 28)),
  ADD CONSTRAINT ck_scheduled_exports__recipients CHECK (cardinality(recipients) <= 10);

SELECT app.enable_rls('app.data_exports');
SELECT app.enable_rls('app.scheduled_exports');
