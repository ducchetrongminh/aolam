ALTER TABLE "member" DROP CONSTRAINT "member_camp_tuyet_son_passed";--> statement-breakpoint
ALTER TABLE "member" DROP CONSTRAINT "member_camp_anoma_ni_lien_passed";--> statement-breakpoint
ALTER TABLE "member" DROP CONSTRAINT "member_camp_tu_dat_da_ty_xa_khu_passed";--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_tuyet_son_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_anoma_ni_lien_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_tu_dat_da_ty_xa_khu_on" date;--> statement-breakpoint
UPDATE "member" SET "camp_tuyet_son_on" = make_date("camp_tuyet_son_year", 1, 1) WHERE "camp_tuyet_son_year" IS NOT NULL;--> statement-breakpoint
UPDATE "member" SET "camp_anoma_ni_lien_on" = make_date("camp_anoma_ni_lien_year", 1, 1) WHERE "camp_anoma_ni_lien_year" IS NOT NULL;--> statement-breakpoint
UPDATE "member" SET "camp_tu_dat_da_ty_xa_khu_on" = make_date("camp_tu_dat_da_ty_xa_khu_year", 1, 1) WHERE "camp_tu_dat_da_ty_xa_khu_year" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "camp_tuyet_son_year";--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "camp_anoma_ni_lien_year";--> statement-breakpoint
ALTER TABLE "member" DROP COLUMN "camp_tu_dat_da_ty_xa_khu_year";--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_tuyet_son_passed" CHECK (not "member"."camp_tuyet_son_passed" or "member"."camp_tuyet_son_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_anoma_ni_lien_passed" CHECK (not "member"."camp_anoma_ni_lien_passed" or "member"."camp_anoma_ni_lien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_tu_dat_da_ty_xa_khu_passed" CHECK (not "member"."camp_tu_dat_da_ty_xa_khu_passed" or "member"."camp_tu_dat_da_ty_xa_khu_on" is not null);