-- Oopa: utility bills for renters. Paste into the Neon SQL Editor and click Run, after neon-manual-update-0015.sql.
-- Safe to run more than once. It only adds new columns; nothing you have is changed or deleted.
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "maintenance_php" numeric(12, 2) DEFAULT 0 NOT NULL;
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "environmental_php" numeric(12, 2) DEFAULT 0 NOT NULL;
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "vat_php" numeric(12, 2) DEFAULT 0 NOT NULL;
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "due_date" date;
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "paid_at" timestamp;
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "paid_by_id" text CONSTRAINT "meter_reading_paid_by_id_user_id_fk" REFERENCES "public"."user"("id") ON DELETE set null;
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "paid_note" text;
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "confirmed_at" timestamp;
ALTER TABLE "meter_reading" ADD COLUMN IF NOT EXISTS "not_received_at" timestamp;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "bill_settings" jsonb;
