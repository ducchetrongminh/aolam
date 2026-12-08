ALTER TABLE "member" DROP CONSTRAINT "member_status";--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "birth_date" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "gender" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "troop_id" uuid;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "squad_id" uuid;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "squad_role" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "joined_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "vow_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "guardian_name" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "guardian_phone" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "current_level" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_mo_mat_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_mo_mat_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_canh_mem_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_canh_mem_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_chan_cung_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_chan_cung_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_tung_bay_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_tung_bay_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_huong_thien_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_huong_thien_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_so_thien_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_so_thien_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_trung_thien_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_trung_thien_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_chanh_thien_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_chanh_thien_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_hoa_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_hoa_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_minh_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_minh_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_kien_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_kien_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_truc_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_truc_exam_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_tuyet_son_year" integer;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_tuyet_son_passed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_anoma_ni_lien_year" integer;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_anoma_ni_lien_passed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_tu_dat_da_ty_xa_khu_year" integer;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_tu_dat_da_ty_xa_khu_passed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_unit_id_troop_id_troop_unit_id_id_fk" FOREIGN KEY ("unit_id","troop_id") REFERENCES "public"."troop"("unit_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_unit_id_troop_id_squad_id_squad_unit_id_troop_id_id_fk" FOREIGN KEY ("unit_id","troop_id","squad_id") REFERENCES "public"."squad"("unit_id","troop_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_squad_leader" ON "member" USING btree ("squad_id") WHERE "member"."squad_role" = 'leader';--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_gender" CHECK ("member"."gender" in ('nam', 'nu'));--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_squad_role" CHECK ("member"."squad_role" in ('leader', 'assistant'));--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_current_level" CHECK ("member"."current_level" in ('mo_mat', 'canh_mem', 'chan_cung', 'tung_bay', 'huong_thien', 'so_thien', 'trung_thien', 'chanh_thien', 'hoa', 'minh', 'kien', 'truc'));--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_doan_sinh_profile" CHECK ("member"."kind" <> 'doan_sinh' or ("member"."troop_id" is not null and "member"."birth_date" is not null and "member"."gender" is not null));--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_squad_in_troop" CHECK ("member"."squad_id" is null or "member"."troop_id" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_role_needs_squad" CHECK ("member"."squad_role" is null or "member"."squad_id" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_mo_mat_exam" CHECK ("member"."lv_mo_mat_exam_on" is null or "member"."lv_mo_mat_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_canh_mem_exam" CHECK ("member"."lv_canh_mem_exam_on" is null or "member"."lv_canh_mem_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_chan_cung_exam" CHECK ("member"."lv_chan_cung_exam_on" is null or "member"."lv_chan_cung_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_tung_bay_exam" CHECK ("member"."lv_tung_bay_exam_on" is null or "member"."lv_tung_bay_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_huong_thien_exam" CHECK ("member"."lv_huong_thien_exam_on" is null or "member"."lv_huong_thien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_so_thien_exam" CHECK ("member"."lv_so_thien_exam_on" is null or "member"."lv_so_thien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_trung_thien_exam" CHECK ("member"."lv_trung_thien_exam_on" is null or "member"."lv_trung_thien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_chanh_thien_exam" CHECK ("member"."lv_chanh_thien_exam_on" is null or "member"."lv_chanh_thien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_hoa_exam" CHECK ("member"."lv_hoa_exam_on" is null or "member"."lv_hoa_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_minh_exam" CHECK ("member"."lv_minh_exam_on" is null or "member"."lv_minh_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_kien_exam" CHECK ("member"."lv_kien_exam_on" is null or "member"."lv_kien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_truc_exam" CHECK ("member"."lv_truc_exam_on" is null or "member"."lv_truc_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_tuyet_son_passed" CHECK (not "member"."camp_tuyet_son_passed" or "member"."camp_tuyet_son_year" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_anoma_ni_lien_passed" CHECK (not "member"."camp_anoma_ni_lien_passed" or "member"."camp_anoma_ni_lien_year" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_tu_dat_da_ty_xa_khu_passed" CHECK (not "member"."camp_tu_dat_da_ty_xa_khu_passed" or "member"."camp_tu_dat_da_ty_xa_khu_year" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_status" CHECK ("member"."status" in ('active', 'inactive', 'transferred'));