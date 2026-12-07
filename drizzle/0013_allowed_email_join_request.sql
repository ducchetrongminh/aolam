CREATE TABLE "allowed_email" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allowed_email_unit_id_email_unique" UNIQUE("unit_id","email"),
	CONSTRAINT "allowed_email_lower" CHECK ("allowed_email"."email" = lower("allowed_email"."email"))
);
--> statement-breakpoint
ALTER TABLE "allowed_email" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "join_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"email" text NOT NULL,
	"full_name" text NOT NULL,
	"dharma_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "join_request_unit_id_email_unique" UNIQUE("unit_id","email"),
	CONSTRAINT "join_request_email_lower" CHECK ("join_request"."email" = lower("join_request"."email"))
);
--> statement-breakpoint
ALTER TABLE "join_request" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "allowed_email" ADD CONSTRAINT "allowed_email_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "join_request" ADD CONSTRAINT "join_request_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "allowed_email" AS PERMISSIVE FOR ALL TO public USING ("allowed_email"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "join_request" AS PERMISSIVE FOR ALL TO public USING ("join_request"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);