-- Oopa: managers update (several people can manage a property). Paste into the Neon SQL Editor and click Run.
-- Safe to run more than once. It only adds a new table; nothing you have is changed or deleted.
CREATE TABLE IF NOT EXISTS "property_manager" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid CONSTRAINT "property_manager_property_id_property_id_fk" REFERENCES "public"."property"("id") ON DELETE cascade,
	"building_id" uuid CONSTRAINT "property_manager_building_id_building_id_fk" REFERENCES "public"."building"("id") ON DELETE cascade,
	"email" text NOT NULL,
	"user_id" text CONSTRAINT "property_manager_user_id_user_id_fk" REFERENCES "public"."user"("id") ON DELETE cascade,
	"token" text,
	"invited_at" timestamp DEFAULT now() NOT NULL,
	"accepted_at" timestamp,
	CONSTRAINT "property_manager_token_unique" UNIQUE("token"),
	CONSTRAINT "property_manager_property_email_uq" UNIQUE("property_id","email"),
	CONSTRAINT "property_manager_building_email_uq" UNIQUE("building_id","email"),
	CONSTRAINT "property_manager_one_place" CHECK (num_nonnulls("property_id", "building_id") = 1)
);
CREATE INDEX IF NOT EXISTS "property_manager_user_idx" ON "property_manager" USING btree ("user_id");
