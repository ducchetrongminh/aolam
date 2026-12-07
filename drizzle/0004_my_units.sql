-- Units where the session's email is an active leader (plan 002: "Đơn vị của tôi", landing
-- rule). Takes the token hash, never an email; sees across units only through this function.
CREATE FUNCTION my_units(p_token_hash text) RETURNS TABLE (unit_id uuid, unit_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT u.id, u.name
  FROM public."session" s
  JOIN public.leader l ON l.email = s.email AND l.status = 'active'
  JOIN public.unit u ON u.id = l.unit_id
  WHERE s.token_hash = p_token_hash AND s.expires_at > now()
  ORDER BY u.name, u.id
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION my_units(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION my_units(text) TO aolam_app;
