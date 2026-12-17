-- Imports: a scanned CSV is uploaded and read, checked into a preview, then written in
-- chunks after confirmation. Imported companies have no account until claimed.

-- AlterTable
ALTER TABLE "app"."companies" ALTER COLUMN "account_user_id" DROP NOT NULL;

-- CreateEnum
CREATE TYPE "app"."import_kind" AS ENUM ('COMPANIES', 'EVENTS', 'USERS', 'ATTENDANCE');
-- CreateEnum
CREATE TYPE "app"."import_status" AS ENUM ('VALIDATING', 'PREVIEW_READY', 'PROCESSING', 'DONE', 'DONE_WITH_ERRORS', 'FAILED', 'CANCELLED');
-- CreateTable
CREATE TABLE "app"."import_uploads" (
    "id" UUID NOT NULL,
    "uploader_staff_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "header" TEXT[],
    "rows" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "import_uploads_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "app"."import_jobs" (
    "id" UUID NOT NULL,
    "kind" "app"."import_kind" NOT NULL,
    "status" "app"."import_status" NOT NULL DEFAULT 'VALIDATING',
    "upload_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "event_id" UUID,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "processed_rows" INTEGER NOT NULL DEFAULT 0,
    "added" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "plan" JSONB NOT NULL DEFAULT '[]',
    "errors" JSONB NOT NULL DEFAULT '[]',
    "created_by_staff_id" UUID NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "ix_import_uploads__created_at" ON "app"."import_uploads"("created_at");
-- CreateIndex
CREATE UNIQUE INDEX "uq_import_uploads__object" ON "app"."import_uploads"("bucket", "path");
-- CreateIndex
CREATE INDEX "ix_import_jobs__status_updated_at" ON "app"."import_jobs"("status", "updated_at");
-- CreateIndex
CREATE INDEX "ix_import_jobs__created_at" ON "app"."import_jobs"("created_at" DESC);
-- CreateIndex
CREATE UNIQUE INDEX "uq_import_jobs__upload_id" ON "app"."import_jobs"("upload_id");
-- AddForeignKey
ALTER TABLE "app"."import_uploads" ADD CONSTRAINT "fk_import_uploads__uploader_staff_id" FOREIGN KEY ("uploader_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."import_jobs" ADD CONSTRAINT "fk_import_jobs__upload_id" FOREIGN KEY ("upload_id") REFERENCES "app"."import_uploads"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."import_jobs" ADD CONSTRAINT "fk_import_jobs__event_id" FOREIGN KEY ("event_id") REFERENCES "app"."events"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."import_jobs" ADD CONSTRAINT "fk_import_jobs__created_by_staff_id" FOREIGN KEY ("created_by_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Checks
ALTER TABLE "app"."import_uploads"
  ADD CONSTRAINT ck_import_uploads__size CHECK (size_bytes > 0 AND size_bytes <= 5242880);
ALTER TABLE "app"."import_jobs"
  ADD CONSTRAINT ck_import_jobs__counts CHECK (
    total_rows >= 0 AND processed_rows >= 0 AND processed_rows <= total_rows AND added >= 0 AND skipped >= 0
  ),
  ADD CONSTRAINT ck_import_jobs__attendance_event CHECK ((kind = 'ATTENDANCE') = (event_id IS NOT NULL));

SELECT app.enable_rls('app.import_uploads');
SELECT app.enable_rls('app.import_jobs');
