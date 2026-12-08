CREATE TABLE "squad" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"troop_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "squad_unit_id_troop_id_id_unique" UNIQUE("unit_id","troop_id","id"),
	CONSTRAINT "squad_kind" CHECK ("squad"."kind" in ('doi', 'chung', 'dan'))
);
--> statement-breakpoint
ALTER TABLE "squad" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "squad" ADD CONSTRAINT "squad_unit_id_troop_id_troop_unit_id_id_fk" FOREIGN KEY ("unit_id","troop_id") REFERENCES "public"."troop"("unit_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "squad_troop_name" ON "squad" USING btree ("unit_id","troop_id",lower(regexp_replace(btrim("name"), '[[:space:]]+', ' ', 'g')));--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "squad" AS PERMISSIVE FOR ALL TO public USING ("squad"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);