-- Oopa: move-in and move-out checklists update. Paste into the Neon SQL Editor and click Run.
-- Safe to run more than once. It only adds new tables; nothing you have is changed or deleted.
DO $$ BEGIN
  CREATE TYPE "public"."inspection_kind" AS ENUM('move_in', 'move_out');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE TABLE IF NOT EXISTS "inspection" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL CONSTRAINT "inspection_application_id_application_id_fk" REFERENCES "public"."application"("id") ON DELETE cascade,
	"kind" "inspection_kind" NOT NULL,
	"inspected_on" date,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"electricity_reading" numeric(12, 2),
	"water_reading" numeric(12, 2),
	"electricity_meter_reading_id" uuid CONSTRAINT "inspection_electricity_meter_reading_id_meter_reading_id_fk" REFERENCES "public"."meter_reading"("id") ON DELETE set null,
	"water_meter_reading_id" uuid CONSTRAINT "inspection_water_meter_reading_id_meter_reading_id_fk" REFERENCES "public"."meter_reading"("id") ON DELETE set null,
	"sent_at" timestamp,
	"confirmed_at" timestamp,
	"renter_note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "inspection_application_kind_uq" UNIQUE("application_id","kind")
);
CREATE TABLE IF NOT EXISTS "inspection_photo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inspection_id" uuid NOT NULL CONSTRAINT "inspection_photo_inspection_id_inspection_id_fk" REFERENCES "public"."inspection"("id") ON DELETE cascade,
	"item_key" text NOT NULL,
	"url" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "move_out" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL CONSTRAINT "move_out_application_id_application_id_fk" REFERENCES "public"."application"("id") ON DELETE cascade,
	"move_out_date" date NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"inspection_date" date NOT NULL,
	"inspection_time" text NOT NULL,
	"proposed_by_owner" boolean DEFAULT false NOT NULL,
	"owner_note" text DEFAULT '' NOT NULL,
	"agreed_at" timestamp,
	"cancelled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "move_out_application_id_unique" UNIQUE("application_id")
);
CREATE INDEX IF NOT EXISTS "inspection_photo_inspection_idx" ON "inspection_photo" USING btree ("inspection_id","created_at");
