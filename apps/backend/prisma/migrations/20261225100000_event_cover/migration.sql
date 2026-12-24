-- Event cover image: the object path in the public bucket.

-- AlterTable
ALTER TABLE "app"."events" ADD COLUMN "cover_path" TEXT;
