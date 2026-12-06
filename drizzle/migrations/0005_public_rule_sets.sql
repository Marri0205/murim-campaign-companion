ALTER TABLE public.game_systems ADD COLUMN is_public boolean NOT NULL DEFAULT false;
ALTER TABLE public.purchases ADD COLUMN system_id uuid;
CREATE POLICY "Everyone reads public rule sets" ON public.game_systems FOR SELECT TO authenticated USING (is_public);

CREATE FUNCTION public.guard_game_system_public() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT NEW.is_public THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_public THEN RETURN NEW; END IF;
  END IF;
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Making a rule set public needs a completed payment' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_game_system_public() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER game_systems_guard_public BEFORE INSERT OR UPDATE OF is_public ON public.game_systems
  FOR EACH ROW EXECUTE FUNCTION public.guard_game_system_public();