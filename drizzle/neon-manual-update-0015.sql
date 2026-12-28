-- Oopa: deposit on the move-out checklist. Paste into the Neon SQL Editor and click Run, after neon-manual-update-0014.sql.
-- Safe to run more than once. It only adds one empty column; nothing you have is changed or deleted.
ALTER TABLE "inspection" ADD COLUMN IF NOT EXISTS "settlement" jsonb;
