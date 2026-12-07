-- Rights of the app role (ADR 0007). Runs as the owner role, so the defaults below apply
-- to every table and function the owner creates later. Later migrations revoke what a
-- table must not allow (e.g. all rights on "Session").
GRANT USAGE ON SCHEMA public TO aolam_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO aolam_app;--> statement-breakpoint
-- New functions are callable by nobody until a migration grants EXECUTE explicitly.
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
