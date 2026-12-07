CREATE TABLE "leader" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"email" text NOT NULL,
	"full_name" text NOT NULL,
	"dharma_name" text,
	"status" text DEFAULT 'active' NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leader_unit_id_email_unique" UNIQUE("unit_id","email"),
	CONSTRAINT "leader_unit_id_id_unique" UNIQUE("unit_id","id"),
	CONSTRAINT "leader_status" CHECK ("leader"."status" in ('active', 'inactive'))
);
--> statement-breakpoint
ALTER TABLE "leader" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "position" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"leader_id" uuid NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "position_kind" CHECK ("position"."kind" in ('unit_head', 'head_leader', 'deputy_head_leader', 'secretary', 'treasurer'))
);
--> statement-breakpoint
ALTER TABLE "position" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "unit" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"commune" text NOT NULL,
	"temple_address" text NOT NULL,
	"join_token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"terms_version" text NOT NULL,
	"terms_accepted_at" timestamp with time zone NOT NULL,
	"terms_accepted_by_email" text NOT NULL,
	CONSTRAINT "unit_join_token_unique" UNIQUE("join_token")
);
--> statement-breakpoint
ALTER TABLE "unit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "leader" ADD CONSTRAINT "leader_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position" ADD CONSTRAINT "position_unit_id_leader_id_leader_unit_id_id_fk" FOREIGN KEY ("unit_id","leader_id") REFERENCES "public"."leader"("unit_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "leader" AS PERMISSIVE FOR ALL TO public USING ("leader"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "position" AS PERMISSIVE FOR ALL TO public USING ("position"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "unit" AS PERMISSIVE FOR ALL TO public USING ("unit"."id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);