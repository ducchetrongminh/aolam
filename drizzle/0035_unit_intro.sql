ALTER TABLE "unit" ADD COLUMN "intro" text;--> statement-breakpoint
ALTER TABLE "unit" ADD CONSTRAINT "unit_intro_length" CHECK (char_length("unit"."intro") <= 120);--> statement-breakpoint
-- Managers write the intro on Thông tin đơn vị (column grants of migration 0023, ADR 0027).
GRANT UPDATE ("intro") ON "unit" TO aolam_app;
