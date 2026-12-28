-- Oopa: bed and breakfast update. Paste into the Neon SQL Editor and click Run.
-- Safe to run more than once. It only adds things; nothing you have is changed or deleted.
ALTER TYPE "public"."property_type" ADD VALUE IF NOT EXISTS 'bnb';
DO $$ BEGIN
  CREATE TYPE "public"."booking_status" AS ENUM('requested', 'confirmed', 'declined', 'cancelled', 'blocked');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
ALTER TABLE "property" ADD COLUMN IF NOT EXISTS "nightly_rate_php" numeric(12, 2);
ALTER TABLE "property" ADD COLUMN IF NOT EXISTS "stay" jsonb;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "bnb_template" text;
-- Lets the database itself refuse two confirmed stays on the same dates.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE IF NOT EXISTS "booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL CONSTRAINT "booking_property_id_property_id_fk" REFERENCES "public"."property"("id") ON DELETE cascade,
	"guest_id" text CONSTRAINT "booking_guest_id_user_id_fk" REFERENCES "public"."user"("id") ON DELETE cascade,
	"status" "booking_status" DEFAULT 'requested' NOT NULL,
	"check_in" date NOT NULL,
	"check_out" date NOT NULL,
	"guests" smallint DEFAULT 1 NOT NULL,
	"quote" jsonb,
	"form" jsonb,
	"agreement" text,
	"signed_name" text,
	"host_signed_name" text,
	"confirmed_at" timestamp,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "booking_dates_valid" CHECK ("check_out" > "check_in"),
	CONSTRAINT "booking_no_overlap" EXCLUDE USING gist ("property_id" WITH =, daterange("check_in", "check_out") WITH &&) WHERE ("status" IN ('confirmed', 'blocked'))
);
CREATE INDEX IF NOT EXISTS "booking_property_idx" ON "booking" USING btree ("property_id","check_in");
CREATE INDEX IF NOT EXISTS "booking_guest_idx" ON "booking" USING btree ("guest_id");
