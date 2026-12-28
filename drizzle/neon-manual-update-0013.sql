-- Oopa: issues and requests update. Paste into the Neon SQL Editor and click Run.
-- Safe to run more than once. It only adds new tables; nothing you have is changed or deleted.
DO $$ BEGIN
  CREATE TYPE "public"."issue_status" AS ENUM('open', 'in_progress', 'resolved');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE TABLE IF NOT EXISTS "issue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL CONSTRAINT "issue_property_id_property_id_fk" REFERENCES "public"."property"("id") ON DELETE cascade,
	"renter_id" text NOT NULL CONSTRAINT "issue_renter_id_user_id_fk" REFERENCES "public"."user"("id") ON DELETE cascade,
	"status" "issue_status" DEFAULT 'open' NOT NULL,
	"category" text NOT NULL,
	"urgent" boolean DEFAULT false NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"photos" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE TABLE IF NOT EXISTS "issue_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL CONSTRAINT "issue_message_issue_id_issue_id_fk" REFERENCES "public"."issue"("id") ON DELETE cascade,
	"author_id" text NOT NULL CONSTRAINT "issue_message_author_id_user_id_fk" REFERENCES "public"."user"("id") ON DELETE cascade,
	"body" text DEFAULT '' NOT NULL,
	"photos" text[] DEFAULT '{}' NOT NULL,
	"status" "issue_status",
	"created_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "issue_property_idx" ON "issue" USING btree ("property_id","status");
CREATE INDEX IF NOT EXISTS "issue_renter_idx" ON "issue" USING btree ("renter_id");
CREATE INDEX IF NOT EXISTS "issue_message_issue_idx" ON "issue_message" USING btree ("issue_id","created_at");
