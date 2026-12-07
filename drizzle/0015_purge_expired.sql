-- Daily clean-up (spec 002, J9): join requests waiting more than 30 days and expired sessions,
-- in every unit. An owner function because row-level security hides other units from the app
-- role; called by the Worker's cron trigger.
CREATE FUNCTION purge_expired() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  DELETE FROM public.join_request WHERE created_at < now() - interval '30 days';
  DELETE FROM public."session" WHERE expires_at <= now();
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION purge_expired() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION purge_expired() TO aolam_app;
