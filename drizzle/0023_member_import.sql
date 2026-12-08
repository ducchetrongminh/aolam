CREATE TABLE "member_import" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"member_kind" text DEFAULT 'huynh_truong' NOT NULL,
	"rows_sha256" text NOT NULL,
	"preview_sha256" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_kind_huynh_truong" CHECK ("member_import"."member_kind" = 'huynh_truong'),
	CONSTRAINT "member_import_sha256" CHECK ("member_import"."rows_sha256" ~ '^[0-9a-f]{64}$' and "member_import"."preview_sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "member_import" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_import" ADD CONSTRAINT "member_import_unit_id_member_id_member_kind_member_unit_id_id_kind_fk" FOREIGN KEY ("unit_id","member_id","member_kind") REFERENCES "public"."member"("unit_id","id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "member_import" AS PERMISSIVE FOR ALL TO public USING ("member_import"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);