-- Owner functions of the AI connection (spec 016, ADR 0030, 0031). They run before any unit is known,
-- so they cannot use withUnit. Only hashes come in; every `p_now` exists so tests can move the clock.
-- A connection is alive while not revoked, now < expires_at (created + 90 days) and now < idle_until.
CREATE FUNCTION ai_client_register(p_client_id text, p_name text, p_redirect_uris text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  DELETE FROM public.ai_client c WHERE c.created_at < now() - interval '24 hours'
    AND NOT EXISTS (SELECT 1 FROM public.ai_connection k WHERE k.client_id = c.client_id);
  IF (SELECT count(*) FROM public.ai_client c WHERE NOT EXISTS
        (SELECT 1 FROM public.ai_connection k WHERE k.client_id = c.client_id)) >= 200 THEN
    RETURN false;
  END IF;
  INSERT INTO public.ai_client (client_id, name, redirect_uris)
  VALUES (p_client_id, left(p_name, 100), p_redirect_uris);
  RETURN true;
END $$;--> statement-breakpoint
CREATE FUNCTION ai_client_get(p_client_id text) RETURNS TABLE (name text, redirect_uris text[])
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT c.name, c.redirect_uris FROM public.ai_client c WHERE c.client_id = p_client_id
$$;--> statement-breakpoint
-- Called after the manager consented. The caller has checked the person manages p_unit.
CREATE FUNCTION ai_code_issue(p_code_hash text, p_client_id text, p_unit integer, p_member integer,
  p_redirect_uri text, p_resource text, p_challenge text, p_now timestamptz DEFAULT now()) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.ai_client c WHERE c.client_id = p_client_id
                 AND p_redirect_uri = ANY (c.redirect_uris))
     OR NOT EXISTS (SELECT 1 FROM public.account a WHERE a.unit_id = p_unit AND a.member_id = p_member)
     OR p_unit IS DISTINCT FROM NULLIF(current_setting('app.unit_id', true), '')::integer THEN
    RETURN false;
  END IF;
  INSERT INTO public.ai_auth_code (code_hash, client_id, unit_id, member_id, redirect_uri, resource,
    challenge, expires_at)
  VALUES (p_code_hash, p_client_id, p_unit, p_member, p_redirect_uri, p_resource, p_challenge,
    p_now + interval '10 minutes');
  RETURN true;
END $$;--> statement-breakpoint
-- Uses the code once (deleted whatever follows) and opens the connection. Returns its id, or
-- nothing when the code is unknown, expired, or does not match client, redirect address or challenge.
CREATE FUNCTION ai_code_exchange(p_code_hash text, p_client_id text, p_redirect_uri text,
  p_challenge text, p_access_hash text, p_refresh_hash text, p_now timestamptz DEFAULT now())
RETURNS TABLE (connection_id integer, unit_id integer, resource text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE c public.ai_auth_code; cname text; cid integer;
BEGIN
  DELETE FROM public.ai_auth_code WHERE code_hash = p_code_hash RETURNING * INTO c;
  IF NOT FOUND OR c.expires_at <= p_now OR c.client_id <> p_client_id
     OR c.redirect_uri <> p_redirect_uri OR c.challenge <> p_challenge THEN
    RETURN;
  END IF;
  SELECT k.name INTO cname FROM public.ai_client k WHERE k.client_id = c.client_id;
  UPDATE public.ai_client k SET last_used_at = p_now WHERE k.client_id = c.client_id;
  INSERT INTO public.ai_connection (unit_id, member_id, client_id, client_name, resource, access_hash,
    access_expires_at, refresh_hash, created_at, expires_at, last_used_at, idle_until)
  VALUES (c.unit_id, c.member_id, c.client_id, cname, c.resource, p_access_hash,
    p_now + interval '1 hour', p_refresh_hash, p_now, p_now + interval '90 days', p_now,
    p_now + interval '30 days')
  RETURNING id INTO cid;
  RETURN QUERY SELECT cid, c.unit_id, c.resource;
END $$;--> statement-breakpoint
-- The guard's first step: token → connection. A use extends the idle limit, never the 90 days.
CREATE FUNCTION ai_token_lookup(p_access_hash text, p_now timestamptz DEFAULT now())
RETURNS TABLE (connection_id integer, unit_id integer, member_id integer, client_name text, resource text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  UPDATE public.ai_connection k SET last_used_at = p_now, idle_until = p_now + interval '30 days'
  WHERE k.access_hash = p_access_hash AND k.revoked_at IS NULL AND k.access_expires_at > p_now
    AND k.expires_at > p_now AND k.idle_until > p_now
  RETURNING k.id, k.unit_id, k.member_id, k.client_name, k.resource
$$;--> statement-breakpoint
-- Refresh rotation. The old refresh token stops working; showing it again revokes the connection.
CREATE FUNCTION ai_token_rotate(p_refresh_hash text, p_client_id text, p_new_access_hash text,
  p_new_refresh_hash text, p_now timestamptz DEFAULT now())
RETURNS TABLE (connection_id integer, unit_id integer, resource text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE k public.ai_connection;
BEGIN
  SELECT * INTO k FROM public.ai_connection x
  WHERE x.client_id = p_client_id AND (x.refresh_hash = p_refresh_hash OR x.prev_refresh_hash = p_refresh_hash)
  FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF k.revoked_at IS NOT NULL OR k.expires_at <= p_now OR k.idle_until <= p_now THEN RETURN; END IF;
  IF k.prev_refresh_hash = p_refresh_hash THEN
    UPDATE public.ai_connection SET revoked_at = p_now, revoked_reason = 'reuse' WHERE id = k.id;
    RETURN;
  END IF;
  UPDATE public.ai_connection SET access_hash = p_new_access_hash, refresh_hash = p_new_refresh_hash,
    prev_refresh_hash = k.refresh_hash, access_expires_at = p_now + interval '1 hour',
    last_used_at = p_now, idle_until = p_now + interval '30 days'
  WHERE id = k.id;
  RETURN QUERY SELECT k.id, k.unit_id, k.resource;
END $$;--> statement-breakpoint
-- /oauth/revoke: by access or refresh hash. Unknown token: nothing happens (RFC 7009).
CREATE FUNCTION ai_token_revoke(p_hash text, p_now timestamptz DEFAULT now()) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  UPDATE public.ai_connection SET revoked_at = p_now, revoked_reason = 'user'
  WHERE revoked_at IS NULL AND (access_hash = p_hash OR refresh_hash = p_hash)
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION ai_client_register(text, text, text[]), ai_client_get(text),
  ai_code_issue(text, text, integer, integer, text, text, text, timestamptz),
  ai_code_exchange(text, text, text, text, text, text, timestamptz),
  ai_token_lookup(text, timestamptz), ai_token_rotate(text, text, text, text, timestamptz),
  ai_token_revoke(text, timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION ai_client_register(text, text, text[]), ai_client_get(text),
  ai_code_issue(text, text, integer, integer, text, text, text, timestamptz),
  ai_code_exchange(text, text, text, text, text, text, timestamptz),
  ai_token_lookup(text, timestamptz), ai_token_rotate(text, text, text, text, timestamptz),
  ai_token_revoke(text, timestamptz) TO aolam_app;--> statement-breakpoint
-- The daily job: codes, previews, unused clients, connections dead for 30 days, audit over 12 months.
CREATE OR REPLACE FUNCTION purge_expired() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  DELETE FROM public.join_request WHERE created_at < now() - interval '30 days';
  DELETE FROM public."session" WHERE expires_at <= now();
  DELETE FROM public.unit WHERE delete_requested_at <= now() - interval '7 days';
  DELETE FROM public.feedback WHERE created_at < now() - interval '6 months';
  DELETE FROM public.ai_auth_code WHERE expires_at <= now();
  DELETE FROM public.ai_preview WHERE created_at < now() - interval '1 hour';
  DELETE FROM public.ai_connection WHERE least(
    COALESCE(revoked_at, 'infinity'), expires_at, idle_until) < now() - interval '30 days';
  DELETE FROM public.ai_client c WHERE c.created_at < now() - interval '24 hours'
    AND NOT EXISTS (SELECT 1 FROM public.ai_connection k WHERE k.client_id = c.client_id);
  DELETE FROM public.ai_audit WHERE created_at < now() - interval '12 months';
$$;
