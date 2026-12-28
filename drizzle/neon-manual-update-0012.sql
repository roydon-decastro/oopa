-- Oopa: post an occupied unit with the date it becomes free. Paste into the Neon SQL Editor and click Run.
-- Safe to run more than once. It only adds one empty column.
ALTER TABLE "property" ADD COLUMN IF NOT EXISTS "vacant_from" date;
