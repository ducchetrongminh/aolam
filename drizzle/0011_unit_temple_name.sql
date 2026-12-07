-- Pre-launch rows (dev, tests) get an empty name; new units must give one (spec 002).
ALTER TABLE "unit" ADD COLUMN "temple_name" text NOT NULL DEFAULT '';--> statement-breakpoint
ALTER TABLE "unit" ALTER COLUMN "temple_name" DROP DEFAULT;
