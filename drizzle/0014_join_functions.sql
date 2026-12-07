-- Join link and requests (spec 002, T5). Like the other owner functions: SECURITY DEFINER, pinned
-- search_path, EXECUTE only for the app role, and the caller is identified by the session's token
-- hash, never by an email argument.

-- "Đơn vị của tôi": also the caller's own pending requests.
DROP FUNCTION my_units(text);--> statement-breakpoint
CREATE FUNCTION my_units(p_token_hash text)
RETURNS TABLE (kind text, unit_id uuid, unit_name text, request_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT 'member'::text, u.id, u.name, NULL::uuid
  FROM public."session" s
  JOIN public.leader l ON l.email = s.email AND l.status = 'active'
  JOIN public.unit u ON u.id = l.unit_id
  WHERE s.token_hash = p_token_hash AND s.expires_at > now()
  UNION ALL
  SELECT 'pending'::text, u.id, u.name, r.id
  FROM public."session" s
  JOIN public.join_request r ON r.email = s.email
  JOIN public.unit u ON u.id = r.unit_id
  WHERE s.token_hash = p_token_hash AND s.expires_at > now()
  ORDER BY 1, 3, 2
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION my_units(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION my_units(text) TO aolam_app;--> statement-breakpoint

-- The join link page: only the unit's name and place, plus the caller's own standing there
-- (anonymous when not logged in).
CREATE FUNCTION unit_by_token(p_join_token text, p_token_hash text)
RETURNS TABLE (unit_id uuid, unit_name text, province_name text, commune_name text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT u.id, u.name, p.name, c.name,
    (CASE
      WHEN s.email IS NULL THEN 'anonymous'
      WHEN l.status IS NOT NULL THEN l.status
      WHEN r.id IS NOT NULL THEN 'pending'
      WHEN a.id IS NOT NULL THEN 'allowlisted'
      ELSE 'none'
    END)::text
  FROM public.unit u
  JOIN public.commune c ON c.code = u.commune
  JOIN public.province p ON p.code = c.province_code
  LEFT JOIN public."session" s ON s.token_hash = p_token_hash AND s.expires_at > now()
  LEFT JOIN public.leader l ON l.unit_id = u.id AND l.email = s.email
  LEFT JOIN public.join_request r ON r.unit_id = u.id AND r.email = s.email
  LEFT JOIN public.allowed_email a ON a.unit_id = u.id AND a.email = s.email
  WHERE u.join_token = p_join_token
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION unit_by_token(text, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION unit_by_token(text, text) TO aolam_app;--> statement-breakpoint

-- Opening the link and giving a name: joins at once when the email is on the unit's list, else
-- leaves a request. The unit row is locked so two submissions cannot both pass the checks.
CREATE FUNCTION join_unit(p_join_token text, p_token_hash text, p_full_name text, p_dharma_name text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_name text := btrim(p_full_name);
  v_dharma text := NULLIF(btrim(p_dharma_name), '');
  v_email text;
  v_unit uuid;
  v_status text;
BEGIN
  IF v_name IS NULL OR v_name = '' OR length(v_name) > 200 OR length(coalesce(v_dharma, '')) > 200 THEN
    RAISE EXCEPTION 'invalid name';
  END IF;
  SELECT s.email INTO v_email FROM public."session" s
    WHERE s.token_hash = p_token_hash AND s.expires_at > now();
  IF v_email IS NULL THEN RETURN 'not_logged_in'; END IF;
  SELECT u.id INTO v_unit FROM public.unit u WHERE u.join_token = p_join_token FOR UPDATE;
  IF v_unit IS NULL THEN RETURN 'invalid'; END IF;
  SELECT l.status INTO v_status FROM public.leader l WHERE l.unit_id = v_unit AND l.email = v_email;
  IF v_status = 'active' THEN RETURN 'already_member'; END IF;
  IF v_status = 'inactive' THEN RETURN 'inactive'; END IF;
  IF EXISTS (SELECT 1 FROM public.join_request r WHERE r.unit_id = v_unit AND r.email = v_email) THEN
    RETURN 'already_pending';
  END IF;
  IF EXISTS (SELECT 1 FROM public.allowed_email a WHERE a.unit_id = v_unit AND a.email = v_email) THEN
    INSERT INTO public.leader (unit_id, email, full_name, dharma_name)
      VALUES (v_unit, v_email, v_name, v_dharma);
    DELETE FROM public.allowed_email a WHERE a.unit_id = v_unit AND a.email = v_email;
    RETURN 'joined';
  END IF;
  INSERT INTO public.join_request (unit_id, email, full_name, dharma_name)
    VALUES (v_unit, v_email, v_name, v_dharma);
  RETURN 'requested';
END
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION join_unit(text, text, text, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION join_unit(text, text, text, text) TO aolam_app;--> statement-breakpoint

-- Cancels the caller's own request; any other request id does nothing.
CREATE FUNCTION cancel_my_request(p_request_id uuid, p_token_hash text)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  WITH d AS (
    DELETE FROM public.join_request r USING public."session" s
    WHERE r.id = p_request_id AND s.token_hash = p_token_hash AND s.expires_at > now()
      AND r.email = s.email
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM d)
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION cancel_my_request(uuid, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION cancel_my_request(uuid, text) TO aolam_app;
