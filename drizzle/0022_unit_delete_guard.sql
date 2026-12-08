-- Spec 002 AC D3: a unit that has any Đoàn sinh cannot be deleted. The app checks first and shows
-- why; this is the backstop. A trigger, not a foreign key, because Huynh trưởng rows must still
-- go with the unit (member.unit_id stays ON DELETE CASCADE).
CREATE FUNCTION unit_delete_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM member WHERE unit_id = OLD.id AND kind = 'doan_sinh') THEN
    RAISE EXCEPTION 'unit % still has Doan sinh', OLD.id USING ERRCODE = '23503';
  END IF;
  RETURN OLD;
END $$;--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION unit_delete_guard() FROM PUBLIC, aolam_app;--> statement-breakpoint
CREATE TRIGGER unit_delete_guard BEFORE DELETE ON unit FOR EACH ROW EXECUTE FUNCTION unit_delete_guard();
