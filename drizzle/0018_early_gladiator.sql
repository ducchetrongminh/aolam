CREATE TABLE "troop_assignment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"leader_id" uuid NOT NULL,
	"troop_id" uuid NOT NULL,
	CONSTRAINT "troop_assignment_leader_id_troop_id_unique" UNIQUE("leader_id","troop_id")
);
--> statement-breakpoint
ALTER TABLE "troop_assignment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "troop_assignment" ADD CONSTRAINT "troop_assignment_unit_id_leader_id_leader_unit_id_id_fk" FOREIGN KEY ("unit_id","leader_id") REFERENCES "public"."leader"("unit_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "troop_assignment" ADD CONSTRAINT "troop_assignment_unit_id_troop_id_troop_unit_id_id_fk" FOREIGN KEY ("unit_id","troop_id") REFERENCES "public"."troop"("unit_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "position_troop_leader" ON "position" USING btree ("troop_id") WHERE "position"."kind" = 'troop_leader';--> statement-breakpoint
CREATE UNIQUE INDEX "position_leader_troop" ON "position" USING btree ("leader_id","troop_id") WHERE "position"."troop_id" is not null;--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "troop_assignment" AS PERMISSIVE FOR ALL TO public USING ("troop_assignment"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);