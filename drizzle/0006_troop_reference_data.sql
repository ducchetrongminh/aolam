CREATE TABLE "commune" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"province_code" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "province" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "troop" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"name" text NOT NULL,
	"branch" text NOT NULL,
	"gender" text NOT NULL,
	CONSTRAINT "troop_unit_id_id_unique" UNIQUE("unit_id","id"),
	CONSTRAINT "troop_branch" CHECK ("troop"."branch" in ('dong', 'thieu', 'thanh')),
	CONSTRAINT "troop_gender" CHECK ("troop"."gender" in ('nam', 'nu', 'chung'))
);
--> statement-breakpoint
ALTER TABLE "troop" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "position" DROP CONSTRAINT "position_kind";--> statement-breakpoint
ALTER TABLE "position" ADD COLUMN "troop_id" uuid;--> statement-breakpoint
ALTER TABLE "commune" ADD CONSTRAINT "commune_province_code_province_code_fk" FOREIGN KEY ("province_code") REFERENCES "public"."province"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "troop" ADD CONSTRAINT "troop_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "troop_unit_name" ON "troop" USING btree ("unit_id",lower(regexp_replace(btrim("name"), '[[:space:]]+', ' ', 'g')));--> statement-breakpoint
ALTER TABLE "position" ADD CONSTRAINT "position_unit_id_troop_id_troop_unit_id_id_fk" FOREIGN KEY ("unit_id","troop_id") REFERENCES "public"."troop"("unit_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position" ADD CONSTRAINT "position_kind" CHECK (("position"."kind" in ('unit_head', 'head_leader', 'deputy_head_leader', 'secretary', 'treasurer') and "position"."troop_id" is null)
        or ("position"."kind" in ('troop_leader', 'assistant_troop_leader') and "position"."troop_id" is not null));--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "troop" AS PERMISSIVE FOR ALL TO public USING ("troop"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);