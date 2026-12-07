-- Sessions (ADR 0008, plan 002). The app role gets no rights on the table; it calls these
-- owner functions with the hash of the cookie's token. Only session_create takes an email,
-- and it is called right after Google's ID token is checked.
REVOKE ALL ON "session" FROM aolam_app;--> statement-breakpoint
CREATE FUNCTION session_create(p_token_hash text, p_email text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  INSERT INTO public."session" (token_hash, email, expires_at)
  VALUES (p_token_hash, lower(p_email), now() + interval '30 days')
$$;--> statement-breakpoint
-- 30 days from last use: reading a live session extends it. Nothing for an expired one.
CREATE FUNCTION session_email(p_token_hash text) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  UPDATE public."session" SET expires_at = now() + interval '30 days'
  WHERE token_hash = p_token_hash AND expires_at > now()
  RETURNING email
$$;--> statement-breakpoint
CREATE FUNCTION session_delete(p_token_hash text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  DELETE FROM public."session" WHERE token_hash = p_token_hash
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION session_create(text, text), session_email(text), session_delete(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION session_create(text, text), session_email(text), session_delete(text) TO aolam_app;
