ALTER TABLE "member" DROP CONSTRAINT "member_unit_id_troop_id_troop_unit_id_id_fk";
--> statement-breakpoint
ALTER TABLE "member" DROP CONSTRAINT "member_unit_id_troop_id_squad_id_squad_unit_id_troop_id_id_fk";
--> statement-breakpoint
ALTER TABLE "unit" ADD COLUMN "delete_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_unit_id_troop_id_troop_unit_id_id_fk" FOREIGN KEY ("unit_id","troop_id") REFERENCES "public"."troop"("unit_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_unit_id_troop_id_squad_id_squad_unit_id_troop_id_id_fk" FOREIGN KEY ("unit_id","troop_id","squad_id") REFERENCES "public"."squad"("unit_id","troop_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Spec 005 / ADR 0014. A unit with Đoàn sinh may be deleted only once its owner-written
-- delete_requested_at is 7 days old. The app role keeps UPDATE on the columns it edits today, but
-- not on delete_requested_at, so it cannot backdate the wait.
REVOKE UPDATE ON "unit" FROM aolam_app;--> statement-breakpoint
GRANT UPDATE ("name", "commune", "temple_name", "temple_address", "join_token") ON "unit" TO aolam_app;--> statement-breakpoint
CREATE OR REPLACE FUNCTION unit_delete_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM member WHERE unit_id = OLD.id AND kind = 'doan_sinh')
     AND NOT (OLD.delete_requested_at IS NOT NULL AND OLD.delete_requested_at <= now() - interval '7 days') THEN
    RAISE EXCEPTION 'unit % still has Doan sinh', OLD.id USING ERRCODE = '23503';
  END IF;
  RETURN OLD;
END $$;--> statement-breakpoint
-- Owner functions, like purge_expired: they run with the owner's rights but only touch the unit
-- the caller's transaction is scoped to (app.unit_id).
CREATE FUNCTION request_unit_delete(p_unit uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  WITH u AS (
    UPDATE public.unit SET delete_requested_at = COALESCE(delete_requested_at, now())
    WHERE id = p_unit AND id = NULLIF(current_setting('app.unit_id', true), '')::uuid
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM u)
$$;--> statement-breakpoint
CREATE FUNCTION cancel_unit_delete(p_unit uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  WITH u AS (
    UPDATE public.unit SET delete_requested_at = NULL
    WHERE id = p_unit AND id = NULLIF(current_setting('app.unit_id', true), '')::uuid
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM u)
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION request_unit_delete(uuid), cancel_unit_delete(uuid) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION request_unit_delete(uuid), cancel_unit_delete(uuid) TO aolam_app;--> statement-breakpoint
-- The daily job also deletes units whose 7 days are over (cascades to everything of the unit).
CREATE OR REPLACE FUNCTION purge_expired() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  DELETE FROM public.join_request WHERE created_at < now() - interval '30 days';
  DELETE FROM public."session" WHERE expires_at <= now();
  DELETE FROM public.unit WHERE delete_requested_at <= now() - interval '7 days';
$$;
