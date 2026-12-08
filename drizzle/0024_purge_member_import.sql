-- Daily clean-up (spec 002 J9; spec 003 M2): also imports left unfinished for more than 24 hours.
CREATE OR REPLACE FUNCTION purge_expired() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  DELETE FROM public.join_request WHERE created_at < now() - interval '30 days';
  DELETE FROM public."session" WHERE expires_at <= now();
  DELETE FROM public.member_import WHERE created_at < now() - interval '24 hours';
$$;
