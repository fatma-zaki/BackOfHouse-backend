-- Phase 7 (support): tickets, their messages and saved replies (macros). New tables only.

-- Never wait long for a lock or run away on a busy database (squawk rules).
SET lock_timeout = '5s';
SET statement_timeout = '60s';

-- CreateEnum
CREATE TYPE "app"."support_ticket_status" AS ENUM ('OPEN', 'WAITING_ON_MEMBER', 'SOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "app"."support_ticket_category" AS ENUM ('POINTS', 'ACCOUNT', 'VERIFICATION', 'COMPANY', 'OTHER');

-- CreateEnum
CREATE TYPE "app"."support_author_type" AS ENUM ('MEMBER', 'ADMIN', 'SYSTEM');

-- CreateTable
CREATE TABLE "app"."support_tickets" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "requester_user_id" UUID NOT NULL,
    "requester_company_id" UUID,
    "subject" TEXT NOT NULL,
    "category" "app"."support_ticket_category" NOT NULL DEFAULT 'OTHER',
    "status" "app"."support_ticket_status" NOT NULL DEFAULT 'OPEN',
    "assignee_staff_id" UUID,
    "first_reply_due_at" TIMESTAMPTZ(6) NOT NULL,
    "first_replied_at" TIMESTAMPTZ(6),
    "last_message_at" TIMESTAMPTZ(6) NOT NULL,
    "solved_at" TIMESTAMPTZ(6),
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."support_messages" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_type" "app"."support_author_type" NOT NULL,
    "author_user_id" UUID,
    "author_staff_id" UUID,
    "body" TEXT NOT NULL,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."support_macros" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL DEFAULT '',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_macros_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_support_tickets__number" ON "app"."support_tickets"("number");

-- CreateIndex
CREATE INDEX "ix_support_tickets__status_last_message" ON "app"."support_tickets"("status", "last_message_at" DESC);

-- CreateIndex
CREATE INDEX "ix_support_tickets__assignee_status" ON "app"."support_tickets"("assignee_staff_id", "status");

-- CreateIndex
CREATE INDEX "ix_support_tickets__requester_created" ON "app"."support_tickets"("requester_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ix_support_messages__ticket_created" ON "app"."support_messages"("ticket_id", "created_at");

-- AddForeignKey
ALTER TABLE "app"."support_tickets" ADD CONSTRAINT "fk_support_tickets__requester_user_id" FOREIGN KEY ("requester_user_id") REFERENCES "app"."users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."support_tickets" ADD CONSTRAINT "fk_support_tickets__requester_company_id" FOREIGN KEY ("requester_company_id") REFERENCES "app"."companies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."support_tickets" ADD CONSTRAINT "fk_support_tickets__assignee_staff_id" FOREIGN KEY ("assignee_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."support_messages" ADD CONSTRAINT "fk_support_messages__ticket_id" FOREIGN KEY ("ticket_id") REFERENCES "app"."support_tickets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."support_messages" ADD CONSTRAINT "fk_support_messages__author_user_id" FOREIGN KEY ("author_user_id") REFERENCES "app"."users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app"."support_messages" ADD CONSTRAINT "fk_support_messages__author_staff_id" FOREIGN KEY ("author_staff_id") REFERENCES "app"."staff_accounts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;



-- Ticket numbers start at #1001.
ALTER SEQUENCE "app"."support_tickets_number_seq" START WITH 1001 RESTART;

-- Checks the application relies on.
ALTER TABLE "app"."support_tickets"
  ADD CONSTRAINT ck_support_tickets__subject_not_blank CHECK (btrim(subject) <> ''),
  ADD CONSTRAINT ck_support_tickets__solved_has_time CHECK ((status = 'SOLVED') <= (solved_at IS NOT NULL)),
  ADD CONSTRAINT ck_support_tickets__closed_has_time CHECK ((status = 'CLOSED') <= (closed_at IS NOT NULL));

ALTER TABLE "app"."support_messages"
  ADD CONSTRAINT ck_support_messages__body_not_blank CHECK (btrim(body) <> ''),
  -- A member writes as themselves, staff as staff; system messages have no author.
  ADD CONSTRAINT ck_support_messages__author CHECK (
    (author_type = 'MEMBER' AND author_user_id IS NOT NULL AND author_staff_id IS NULL AND NOT internal)
    OR (author_type = 'ADMIN' AND author_staff_id IS NOT NULL AND author_user_id IS NULL)
    OR (author_type = 'SYSTEM' AND author_user_id IS NULL AND author_staff_id IS NULL)
  );

ALTER TABLE "app"."support_macros"
  ADD CONSTRAINT ck_support_macros__title_not_blank CHECK (btrim(title) <> ''),
  ADD CONSTRAINT ck_support_macros__body_not_blank CHECK (btrim(body_en) <> '');

-- Messages are append-only.
CREATE TRIGGER trg_support_messages__immutable
  BEFORE UPDATE OR DELETE ON "app"."support_messages"
  FOR EACH ROW EXECUTE FUNCTION app.raise_immutable();

SELECT app.enable_rls('app.support_tickets');
SELECT app.enable_rls('app.support_messages');
SELECT app.enable_rls('app.support_macros');
