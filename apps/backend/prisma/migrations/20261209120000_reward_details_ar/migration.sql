-- Arabic benefits, steps and note for rewards. The existing columns keep the English.

-- Never wait long for a lock or run away on a busy database (squawk rules).
SET lock_timeout = '5s';
SET statement_timeout = '60s';

ALTER TABLE "app"."rewards"
    ADD COLUMN "benefits_ar" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "steps_ar" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "note_ar" TEXT NOT NULL DEFAULT '';
