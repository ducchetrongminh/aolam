-- ADR 0011 (spec 002 T13): `leader` becomes `member` (kind huynh_truong) + `account`. Test data
-- only: member ids are the old leader ids, so position and troop_assignment keep their rows.
CREATE TABLE "account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"email" text NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_member_id_unique" UNIQUE("member_id"),
	CONSTRAINT "account_unit_id_email_unique" UNIQUE("unit_id","email"),
	CONSTRAINT "account_email_lower" CHECK ("account"."email" = lower("account"."email"))
);
--> statement-breakpoint
ALTER TABLE "account" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "member" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"full_name" text NOT NULL,
	"dharma_name" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_unit_id_id_unique" UNIQUE("unit_id","id"),
	CONSTRAINT "member_unit_id_id_kind_unique" UNIQUE("unit_id","id","kind"),
	CONSTRAINT "member_kind" CHECK ("member"."kind" in ('doan_sinh', 'huynh_truong')),
	CONSTRAINT "member_status" CHECK ("member"."status" in ('active', 'inactive'))
);
--> statement-breakpoint
ALTER TABLE "member" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_unit_id_member_id_member_unit_id_id_fk" FOREIGN KEY ("unit_id","member_id") REFERENCES "public"."member"("unit_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "account" AS PERMISSIVE FOR ALL TO public USING ("account"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "unit_isolation" ON "member" AS PERMISSIVE FOR ALL TO public USING ("member"."unit_id" = NULLIF(current_setting('app.unit_id', true), '')::uuid);--> statement-breakpoint
INSERT INTO "member" ("id", "unit_id", "kind", "full_name", "dharma_name", "status", "created_at")
  SELECT "id", "unit_id", 'huynh_truong', "full_name", "dharma_name", "status", "created_at" FROM "leader";--> statement-breakpoint
INSERT INTO "account" ("unit_id", "member_id", "email", "is_admin", "created_at")
  SELECT "unit_id", "id", "email", "is_admin", "created_at" FROM "leader";--> statement-breakpoint
ALTER TABLE "position" DROP CONSTRAINT "position_unit_id_leader_id_leader_unit_id_id_fk";--> statement-breakpoint
ALTER TABLE "troop_assignment" DROP CONSTRAINT "troop_assignment_unit_id_leader_id_leader_unit_id_id_fk";--> statement-breakpoint
ALTER TABLE "position" RENAME COLUMN "leader_id" TO "member_id";--> statement-breakpoint
ALTER TABLE "troop_assignment" RENAME COLUMN "leader_id" TO "member_id";--> statement-breakpoint
ALTER TABLE "troop_assignment" RENAME CONSTRAINT "troop_assignment_leader_id_troop_id_unique" TO "troop_assignment_member_id_troop_id_unique";--> statement-breakpoint
ALTER INDEX "position_leader_kind" RENAME TO "position_member_kind";--> statement-breakpoint
ALTER INDEX "position_leader_troop" RENAME TO "position_member_troop";--> statement-breakpoint
ALTER TABLE "position" ADD COLUMN "member_kind" text DEFAULT 'huynh_truong' NOT NULL;--> statement-breakpoint
ALTER TABLE "troop_assignment" ADD COLUMN "member_kind" text DEFAULT 'huynh_truong' NOT NULL;--> statement-breakpoint
ALTER TABLE "position" ADD CONSTRAINT "member_kind_huynh_truong" CHECK ("position"."member_kind" = 'huynh_truong');--> statement-breakpoint
ALTER TABLE "troop_assignment" ADD CONSTRAINT "member_kind_huynh_truong" CHECK ("troop_assignment"."member_kind" = 'huynh_truong');--> statement-breakpoint
ALTER TABLE "position" ADD CONSTRAINT "position_unit_id_member_id_member_kind_member_unit_id_id_kind_fk" FOREIGN KEY ("unit_id","member_id","member_kind") REFERENCES "public"."member"("unit_id","id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "troop_assignment" ADD CONSTRAINT "troop_assignment_unit_id_member_id_member_kind_member_unit_id_id_kind_fk" FOREIGN KEY ("unit_id","member_id","member_kind") REFERENCES "public"."member"("unit_id","id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

-- Login looks the email up in `account`; the person must be an active member.
CREATE OR REPLACE FUNCTION my_units(p_token_hash text)
RETURNS TABLE (kind text, unit_id uuid, unit_name text, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT 'member'::text, u.id, u.name, NULL::uuid
  FROM public."session" s
  JOIN public.account a ON a.email = s.email
  JOIN public.member m ON m.unit_id = a.unit_id AND m.id = a.member_id AND m.status = 'active' AND m.kind = 'huynh_truong'
  JOIN public.unit u ON u.id = a.unit_id
  WHERE s.token_hash = p_token_hash AND s.expires_at > now()
  UNION ALL
  SELECT 'pending'::text, u.id, u.name, r.id
  FROM public."session" s
  JOIN public.join_request r ON r.email = s.email AND r.created_at > now() - interval '30 days'
  JOIN public.unit u ON u.id = r.unit_id
  WHERE s.token_hash = p_token_hash AND s.expires_at > now()
  ORDER BY 1, 3, 2
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION unit_by_token(p_join_token text, p_token_hash text)
RETURNS TABLE (unit_id uuid, unit_name text, province_name text, commune_name text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT u.id, u.name, p.name, c.name,
    (CASE
      WHEN s.email IS NULL THEN 'anonymous'
      WHEN m.status IS NOT NULL THEN m.status
      WHEN r.id IS NOT NULL THEN 'pending'
      WHEN al.id IS NOT NULL THEN 'allowlisted'
      ELSE 'none'
    END)::text
  FROM public.unit u
  JOIN public.commune c ON c.code = u.commune
  JOIN public.province p ON p.code = c.province_code
  LEFT JOIN public."session" s ON s.token_hash = p_token_hash AND s.expires_at > now()
  LEFT JOIN public.account ac ON ac.unit_id = u.id AND ac.email = s.email
  LEFT JOIN public.member m ON m.unit_id = ac.unit_id AND m.id = ac.member_id AND m.kind = 'huynh_truong'
  LEFT JOIN public.join_request r ON r.unit_id = u.id AND r.email = s.email
    AND r.created_at > now() - interval '30 days'
  LEFT JOIN public.allowed_email al ON al.unit_id = u.id AND al.email = s.email
  WHERE u.join_token = p_join_token
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION join_unit(p_join_token text, p_token_hash text, p_full_name text, p_dharma_name text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_name text := btrim(p_full_name);
  v_dharma text := NULLIF(btrim(p_dharma_name), '');
  v_email text;
  v_unit uuid;
  v_status text;
  v_member uuid;
BEGIN
  IF v_name IS NULL OR v_name = '' OR length(v_name) > 200 OR length(coalesce(v_dharma, '')) > 200 THEN
    RAISE EXCEPTION 'invalid name';
  END IF;
  SELECT s.email INTO v_email FROM public."session" s
    WHERE s.token_hash = p_token_hash AND s.expires_at > now();
  IF v_email IS NULL THEN RETURN 'not_logged_in'; END IF;
  SELECT u.id INTO v_unit FROM public.unit u WHERE u.join_token = p_join_token FOR UPDATE;
  IF v_unit IS NULL THEN RETURN 'invalid'; END IF;
  SELECT m.status INTO v_status FROM public.account ac
    JOIN public.member m ON m.unit_id = ac.unit_id AND m.id = ac.member_id
    WHERE ac.unit_id = v_unit AND ac.email = v_email AND m.kind = 'huynh_truong';
  IF v_status = 'active' THEN RETURN 'already_member'; END IF;
  IF v_status = 'inactive' THEN RETURN 'inactive'; END IF;
  -- A request older than 30 days counts as absent (the daily purge may not have run yet).
  DELETE FROM public.join_request r
    WHERE r.unit_id = v_unit AND r.email = v_email AND r.created_at <= now() - interval '30 days';
  IF EXISTS (SELECT 1 FROM public.join_request r WHERE r.unit_id = v_unit AND r.email = v_email) THEN
    RETURN 'already_pending';
  END IF;
  IF EXISTS (SELECT 1 FROM public.allowed_email a WHERE a.unit_id = v_unit AND a.email = v_email) THEN
    v_member := gen_random_uuid();
    INSERT INTO public.member (id, unit_id, kind, full_name, dharma_name)
      VALUES (v_member, v_unit, 'huynh_truong', v_name, v_dharma);
    INSERT INTO public.account (unit_id, member_id, email) VALUES (v_unit, v_member, v_email);
    DELETE FROM public.allowed_email a WHERE a.unit_id = v_unit AND a.email = v_email;
    RETURN 'joined';
  END IF;
  INSERT INTO public.join_request (unit_id, email, full_name, dharma_name)
    VALUES (v_unit, v_email, v_name, v_dharma);
  RETURN 'requested';
END
$$;--> statement-breakpoint
DROP TABLE "leader";
