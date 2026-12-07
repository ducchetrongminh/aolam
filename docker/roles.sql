-- Two roles (ADR 0007). The owner owns tables and runs migrations; the app role owns
-- nothing and is what the running app (and every test) connects as.
-- Passwords below are for local development only. Production creates the roles by hand
-- with real passwords (Neon console roles join neon_superuser, so use SQL).
CREATE ROLE aolam_owner LOGIN PASSWORD 'aolam_owner';
CREATE ROLE aolam_app LOGIN PASSWORD 'aolam_app' NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB;
ALTER DATABASE aolam OWNER TO aolam_owner;
