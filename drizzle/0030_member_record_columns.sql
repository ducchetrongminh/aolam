ALTER TABLE "member" ADD COLUMN "family_register_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "bhd_register_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "birth_place" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "refuge_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "ordination_master" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "father_name" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "mother_name" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_mo_mat_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_canh_mem_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_chan_cung_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_tung_bay_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_huong_thien_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_so_thien_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_trung_thien_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_chanh_thien_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_hoa_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_minh_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_kien_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "lv_truc_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_tuyet_son_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_anoma_ni_lien_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "camp_tu_dat_da_ty_xa_khu_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_lv_kien_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_lv_kien_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_lv_tri_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_lv_tri_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_lv_dinh_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_lv_dinh_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_lv_luc_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_lv_luc_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_camp_loc_uyen_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_camp_loc_uyen_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_camp_a_duc_son_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_camp_a_duc_son_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_camp_huyen_trang_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_camp_huyen_trang_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_camp_van_hanh_on" date;--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "leader_camp_van_hanh_decision_no" text;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_mo_mat_decision" CHECK ("member"."lv_mo_mat_decision_no" is null or "member"."lv_mo_mat_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_canh_mem_decision" CHECK ("member"."lv_canh_mem_decision_no" is null or "member"."lv_canh_mem_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_chan_cung_decision" CHECK ("member"."lv_chan_cung_decision_no" is null or "member"."lv_chan_cung_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_tung_bay_decision" CHECK ("member"."lv_tung_bay_decision_no" is null or "member"."lv_tung_bay_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_huong_thien_decision" CHECK ("member"."lv_huong_thien_decision_no" is null or "member"."lv_huong_thien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_so_thien_decision" CHECK ("member"."lv_so_thien_decision_no" is null or "member"."lv_so_thien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_trung_thien_decision" CHECK ("member"."lv_trung_thien_decision_no" is null or "member"."lv_trung_thien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_chanh_thien_decision" CHECK ("member"."lv_chanh_thien_decision_no" is null or "member"."lv_chanh_thien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_hoa_decision" CHECK ("member"."lv_hoa_decision_no" is null or "member"."lv_hoa_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_minh_decision" CHECK ("member"."lv_minh_decision_no" is null or "member"."lv_minh_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_kien_decision" CHECK ("member"."lv_kien_decision_no" is null or "member"."lv_kien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_lv_truc_decision" CHECK ("member"."lv_truc_decision_no" is null or "member"."lv_truc_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_tuyet_son_decision" CHECK ("member"."camp_tuyet_son_decision_no" is null or "member"."camp_tuyet_son_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_anoma_ni_lien_decision" CHECK ("member"."camp_anoma_ni_lien_decision_no" is null or "member"."camp_anoma_ni_lien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_camp_tu_dat_da_ty_xa_khu_decision" CHECK ("member"."camp_tu_dat_da_ty_xa_khu_decision_no" is null or "member"."camp_tu_dat_da_ty_xa_khu_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_leader_lv_kien_decision" CHECK ("member"."leader_lv_kien_decision_no" is null or "member"."leader_lv_kien_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_leader_lv_tri_decision" CHECK ("member"."leader_lv_tri_decision_no" is null or "member"."leader_lv_tri_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_leader_lv_dinh_decision" CHECK ("member"."leader_lv_dinh_decision_no" is null or "member"."leader_lv_dinh_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_leader_lv_luc_decision" CHECK ("member"."leader_lv_luc_decision_no" is null or "member"."leader_lv_luc_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_leader_camp_loc_uyen_decision" CHECK ("member"."leader_camp_loc_uyen_decision_no" is null or "member"."leader_camp_loc_uyen_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_leader_camp_a_duc_son_decision" CHECK ("member"."leader_camp_a_duc_son_decision_no" is null or "member"."leader_camp_a_duc_son_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_leader_camp_huyen_trang_decision" CHECK ("member"."leader_camp_huyen_trang_decision_no" is null or "member"."leader_camp_huyen_trang_on" is not null);--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_leader_camp_van_hanh_decision" CHECK ("member"."leader_camp_van_hanh_decision_no" is null or "member"."leader_camp_van_hanh_on" is not null);