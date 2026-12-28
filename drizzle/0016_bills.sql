ALTER TABLE "meter_reading" ADD COLUMN "maintenance_php" numeric(12, 2) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD COLUMN "environmental_php" numeric(12, 2) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD COLUMN "vat_php" numeric(12, 2) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD COLUMN "paid_at" timestamp;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD COLUMN "paid_by_id" text;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD COLUMN "paid_note" text;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD COLUMN "confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD COLUMN "not_received_at" timestamp;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "bill_settings" jsonb;--> statement-breakpoint
ALTER TABLE "meter_reading" ADD CONSTRAINT "meter_reading_paid_by_id_user_id_fk" FOREIGN KEY ("paid_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;