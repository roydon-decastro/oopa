CREATE TYPE "public"."booking_status" AS ENUM('requested', 'confirmed', 'declined', 'cancelled', 'blocked');--> statement-breakpoint
ALTER TYPE "public"."property_type" ADD VALUE 'bnb';--> statement-breakpoint
CREATE TABLE "booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"guest_id" text,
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
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "nightly_rate_php" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "property" ADD COLUMN "stay" jsonb;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "bnb_template" text;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_property_id_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."property"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_guest_id_user_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_property_idx" ON "booking" USING btree ("property_id","check_in");--> statement-breakpoint
CREATE INDEX "booking_guest_idx" ON "booking" USING btree ("guest_id");--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_dates_valid" CHECK ("check_out" > "check_in");--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_no_overlap" EXCLUDE USING gist ("property_id" WITH =, daterange("check_in", "check_out") WITH &&) WHERE ("status" IN ('confirmed', 'blocked'));
