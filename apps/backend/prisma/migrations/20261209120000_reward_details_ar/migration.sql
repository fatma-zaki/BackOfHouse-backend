-- Arabic benefits, steps and note for rewards. The existing columns keep the English text.
ALTER TABLE "app"."rewards"
    ADD COLUMN "benefits_ar" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "steps_ar" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "note_ar" TEXT NOT NULL DEFAULT '';
