-- Support, completed: attachments (uploaded, then sent with a message), the requester's
-- satisfaction rating, the overdue first-reply alert, and who edited a saved reply.

-- CreateEnum
CREATE TYPE "app"."support_rating" AS ENUM ('GOOD', 'BAD');
-- AlterTable
ALTER TABLE "app"."support_tickets" ADD COLUMN     "rated_at" TIMESTAMPTZ(6),
ADD COLUMN     "rating" "app"."support_rating",
ADD COLUMN     "rating_comment" TEXT,
ADD COLUMN     "sla_alerted_at" TIMESTAMPTZ(6);
-- AlterTable
ALTER TABLE "app"."support_macros" ADD COLUMN     "updated_by_staff_id" UUID;
-- CreateTable
CREATE TABLE "app"."support_attachments" (
    "id" UUID NOT NULL,
    "ticket_id" UUID,
    "message_id" UUID,
    "uploader_user_id" UUID,
    "uploader_staff_id" UUID,
    "file_name" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "support_attachments_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "ix_support_attachments__ticket_message" ON "app"."support_attachments"("ticket_id", "message_id");
-- CreateIndex
CREATE INDEX "ix_support_attachments__pending" ON "app"."support_attachments"("message_id", "created_at");
-- CreateIndex
CREATE UNIQUE INDEX "uq_support_attachments__object" ON "app"."support_attachments"("bucket", "path");
-- CreateIndex
CREATE INDEX "ix_support_tickets__status_due" ON "app"."support_tickets"("status", "first_reply_due_at");
-- AddForeignKey
ALTER TABLE "app"."support_attachments" ADD CONSTRAINT "fk_support_attachments__ticket_id" FOREIGN KEY ("ticket_id") REFERENCES "app"."support_tickets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."support_attachments" ADD CONSTRAINT "fk_support_attachments__message_id" FOREIGN KEY ("message_id") REFERENCES "app"."support_messages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."support_attachments" ADD CONSTRAINT "fk_support_attachments__uploader_user_id" FOREIGN KEY ("uploader_user_id") REFERENCES "app"."users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."support_attachments" ADD CONSTRAINT "fk_support_attachments__uploader_staff_id" FOREIGN KEY ("uploader_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
-- AddForeignKey
ALTER TABLE "app"."support_macros" ADD CONSTRAINT "fk_support_macros__updated_by_staff_id" FOREIGN KEY ("updated_by_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Checks
ALTER TABLE "app"."support_tickets"
  ADD CONSTRAINT ck_support_tickets__rating_has_time CHECK ((rating IS NULL) = (rated_at IS NULL)),
  ADD CONSTRAINT ck_support_tickets__comment_needs_rating CHECK (rating_comment IS NULL OR rating IS NOT NULL);

ALTER TABLE "app"."support_attachments"
  ADD CONSTRAINT ck_support_attachments__sent_together CHECK ((ticket_id IS NULL) = (message_id IS NULL)),
  ADD CONSTRAINT ck_support_attachments__uploader CHECK (num_nonnulls(uploader_user_id, uploader_staff_id) = 1),
  ADD CONSTRAINT ck_support_attachments__size CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  ADD CONSTRAINT ck_support_attachments__content_type CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png'));

SELECT app.enable_rls('app.support_attachments');
