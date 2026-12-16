-- Email + password credentials. Owned by aolam_owner; aolam_app has no direct table rights
-- and accesses it only through SECURITY DEFINER functions (same pattern as session).
CREATE TABLE "user_credential" (
	"email" text PRIMARY KEY NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_credential_email_lower" CHECK ("user_credential"."email" = lower("user_credential"."email"))
);--> statement-breakpoint
REVOKE ALL ON "user_credential" FROM aolam_app;--> statement-breakpoint
-- Returns true if the email was registered, false if it already exists.
CREATE FUNCTION credential_create(p_email text, p_password_hash text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  WITH ins AS (
    INSERT INTO public."user_credential" (email, password_hash)
    VALUES (lower(p_email), p_password_hash)
    ON CONFLICT (email) DO NOTHING
    RETURNING true AS ok
  )
  SELECT COALESCE((SELECT ok FROM ins), false)
$$;--> statement-breakpoint
-- Returns the stored hash for constant-time verification on the server, or null if absent.
CREATE FUNCTION credential_hash(p_email text) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT password_hash FROM public."user_credential" WHERE email = lower(p_email)
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION credential_create(text, text), credential_hash(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION credential_create(text, text), credential_hash(text) TO aolam_app;
