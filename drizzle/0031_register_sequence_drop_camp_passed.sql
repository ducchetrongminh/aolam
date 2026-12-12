-- A camp date now means passed (PO, 12/12/2026): a camp attended but not passed loses its date.
UPDATE "member" SET "camp_tuyet_son_on" = NULL, "camp_tuyet_son_decision_no" = NULL WHERE NOT "camp_tuyet_son_passed";--> statement-breakpoint
UPDATE "member" SET "camp_anoma_ni_lien_on" = NULL, "camp_anoma_ni_lien_decision_no" = NULL WHERE NOT "camp_anoma_ni_lien_passed";--> statement-breakpoint
UPDATE "member" SET "camp_tu_dat_da_ty_xa_khu_on" = NULL, "camp_tu_dat_da_ty_xa_khu_decision_no" = NULL WHERE NOT "camp_tu_dat_da_ty_xa_khu_passed";--> statement-breakpoint
CREATE TABLE "register_sequence" (
	"unit_id" integer PRIMARY KEY NOT NULL,
	"prefix" text DEFAULT '' NOT NULL,
	"digits" smallint DEFAULT 3 NOT NULL,
	"next_no" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "register_sequence_digits" CHECK ("register_sequence"."digits" between 1 and 9),
	CONSTRAINT "register_sequence_next" CHECK ("register_sequence"."next_no" >= 1),
	CONSTRAINT "register_sequence_prefix" CHECK (char_length("register_sequence"."prefix") <= 10)
);
--> statement-breakpoint
ALTER TABLE "register_sequence" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member" DROP CONSTRAINT "member_camp_tuyet_son_passed";--> statement-breakpoint
ALTER TABLE "member" DROP CONSTRAINT "member_camp_anoma_ni_lien_passed";--> statement-breakpoint
ALTER TABLE "member" DROP CONSTRAINT "member_camp_tu_dat_da_ty_xa_khu_passed";--> statement-breakpoint
ALTER TABLE "register_sequence" ADD CONSTRAINT "register_sequence_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_family_register_no" ON "member" USING btree ("unit_id",lower(trim("family_register_no"))) WHERE "member"."family_register_no" is not null;--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "camp_tuyet_son_passed";--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "camp_anoma_ni_lien_passed";--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "camp_tu_dat_da_ty_xa_khu_passed";--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "register_sequence" AS PERMISSIVE FOR ALL TO public USING ("register_sequence"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::integer);
--> statement-breakpoint
INSERT INTO "register_sequence" ("unit_id") SELECT "id" FROM "unit";
