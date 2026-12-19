-- Data subject requests (PDPL, D10): a copy of a member's data, or erasing their account
-- (the users row stays, anonymised, with deleted_at).

-- AlterTable
ALTER TABLE "app"."users" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

-- CreateEnum
CREATE TYPE "app"."data_request_type" AS ENUM ('DOWNLOAD', 'DELETE');
-- CreateEnum
CREATE TYPE "app"."data_request_status" AS ENUM ('QUEUED', 'PROCESSING', 'DONE', 'FAILED');
-- CreateTable
CREATE TABLE "app"."data_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "app"."data_request_type" NOT NULL,
    "status" "app"."data_request_status" NOT NULL DEFAULT 'QUEUED',
    "requested_by_staff_id" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "bucket" TEXT,
    "path" TEXT,
    "expires_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "data_requests_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "ix_data_requests__status_created" ON "app"."data_requests"("status", "created_at");
-- CreateIndex
CREATE INDEX "ix_data_requests__user_created" ON "app"."data_requests"("user_id", "created_at" DESC);
-- AddForeignKey
ALTER TABLE "app"."data_requests" ADD CONSTRAINT "fk_data_requests__user_id" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."data_requests" ADD CONSTRAINT "fk_data_requests__requested_by_staff_id" FOREIGN KEY ("requested_by_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Checks
ALTER TABLE "app"."data_requests"
  ADD CONSTRAINT ck_data_requests__done_has_time CHECK ((status = 'DONE') = (completed_at IS NOT NULL));
-- One open request of each type per member.
CREATE UNIQUE INDEX "uq_data_requests__open_per_type" ON "app"."data_requests"("user_id", "type") WHERE status IN ('QUEUED', 'PROCESSING');

SELECT app.enable_rls('app.data_requests');
