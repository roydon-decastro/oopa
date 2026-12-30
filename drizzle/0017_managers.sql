CREATE TABLE "property_manager" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid,
	"building_id" uuid,
	"email" text NOT NULL,
	"user_id" text,
	"token" text,
	"invited_at" timestamp DEFAULT now() NOT NULL,
	"accepted_at" timestamp,
	CONSTRAINT "property_manager_token_unique" UNIQUE("token"),
	CONSTRAINT "property_manager_property_email_uq" UNIQUE("property_id","email"),
	CONSTRAINT "property_manager_building_email_uq" UNIQUE("building_id","email"),
	CONSTRAINT "property_manager_one_place" CHECK (num_nonnulls("property_manager"."property_id", "property_manager"."building_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "property_manager" ADD CONSTRAINT "property_manager_property_id_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."property"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_manager" ADD CONSTRAINT "property_manager_building_id_building_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."building"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_manager" ADD CONSTRAINT "property_manager_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "property_manager_user_idx" ON "property_manager" USING btree ("user_id");