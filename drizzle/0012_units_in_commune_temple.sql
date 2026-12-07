-- The list on the create-unit page now shows the temple name and address; the month created is
-- no longer returned (PO, 07/12/2026).
DROP FUNCTION units_in_commune(text);--> statement-breakpoint
CREATE FUNCTION units_in_commune(p_commune text)
RETURNS TABLE (unit_name text, temple_name text, temple_address text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT name, temple_name, temple_address
  FROM public.unit WHERE commune = p_commune ORDER BY created_at, id
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION units_in_commune(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION units_in_commune(text) TO aolam_app;
