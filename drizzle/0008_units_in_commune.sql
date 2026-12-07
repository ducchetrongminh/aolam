-- Reference data is read-only for the app role.
REVOKE INSERT, UPDATE, DELETE ON province, commune FROM aolam_app;--> statement-breakpoint
-- Units already in a commune, for the create-unit page (spec 002): name, temple address and
-- month/year created only, nothing else. Called after login; takes no email or session.
CREATE FUNCTION units_in_commune(p_commune text)
RETURNS TABLE (unit_name text, temple_address text, created_month text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT name, temple_address, to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'MM/YYYY')
  FROM public.unit WHERE commune = p_commune ORDER BY created_at, id
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION units_in_commune(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION units_in_commune(text) TO aolam_app;
