CREATE TYPE "public"."inspection_kind" AS ENUM('move_in', 'move_out');--> statement-breakpoint
CREATE TABLE "inspection" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"kind" "inspection_kind" NOT NULL,
	"inspected_on" date,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"electricity_reading" numeric(12, 2),
	"water_reading" numeric(12, 2),
	"electricity_meter_reading_id" uuid,
	"water_meter_reading_id" uuid,
	"sent_at" timestamp,
	"confirmed_at" timestamp,
	"renter_note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "inspection_application_kind_uq" UNIQUE("application_id","kind")
);
--> statement-breakpoint
CREATE TABLE "inspection_photo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inspection_id" uuid NOT NULL,
	"item_key" text NOT NULL,
	"url" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "move_out" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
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
--> statement-breakpoint
ALTER TABLE "inspection" ADD CONSTRAINT "inspection_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection" ADD CONSTRAINT "inspection_electricity_meter_reading_id_meter_reading_id_fk" FOREIGN KEY ("electricity_meter_reading_id") REFERENCES "public"."meter_reading"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection" ADD CONSTRAINT "inspection_water_meter_reading_id_meter_reading_id_fk" FOREIGN KEY ("water_meter_reading_id") REFERENCES "public"."meter_reading"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inspection_photo" ADD CONSTRAINT "inspection_photo_inspection_id_inspection_id_fk" FOREIGN KEY ("inspection_id") REFERENCES "public"."inspection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "move_out" ADD CONSTRAINT "move_out_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "inspection_photo_inspection_idx" ON "inspection_photo" USING btree ("inspection_id","created_at");