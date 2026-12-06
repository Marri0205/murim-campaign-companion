ALTER TABLE public.campaigns ADD COLUMN system_id uuid REFERENCES public.game_systems(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.campaigns.system_id IS 'The game this campaign is played in; NULL is Murim, like characters.system_id.';
CREATE INDEX campaigns_system_id_idx ON public.campaigns (system_id);

-- A campaign may use a built-in game, the Dungeon Master's own game or a public one,
-- and its game is fixed once characters are in it.
CREATE FUNCTION public.guard_campaign_system() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.system_id IS NOT DISTINCT FROM OLD.system_id THEN RETURN NEW; END IF;
    -- Deleting a custom game clears it from its campaigns and characters together.
    IF NEW.system_id IS NULL AND NOT EXISTS (SELECT 1 FROM public.game_systems s WHERE s.id = OLD.system_id) THEN RETURN NEW; END IF;
    IF EXISTS (SELECT 1 FROM public.characters c WHERE c.campaign_id = NEW.id) THEN
      RAISE EXCEPTION 'The game cannot change while characters are in the campaign';
    END IF;
  END IF;
  IF uid IS NULL OR NEW.system_id IS NULL THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.game_systems s WHERE s.id = NEW.system_id AND (s.is_builtin OR s.is_public OR s.owner_id = uid)) THEN
    RAISE EXCEPTION 'This game is not available to you' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_campaign_system() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER campaigns_guard_system BEFORE INSERT OR UPDATE OF system_id ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.guard_campaign_system();

-- A character can only be in a campaign of the game it was made for. Applies to everyone.
CREATE FUNCTION public.guard_character_campaign_game() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE campaign_system uuid;
BEGIN
  IF NEW.campaign_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.campaign_id IS NOT DISTINCT FROM OLD.campaign_id AND NEW.system_id IS NOT DISTINCT FROM OLD.system_id THEN RETURN NEW; END IF;
    -- Deleting a custom game clears it from its campaigns and characters together.
    IF NEW.system_id IS NULL AND OLD.system_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.game_systems s WHERE s.id = OLD.system_id) THEN RETURN NEW; END IF;
  END IF;
  SELECT c.system_id INTO campaign_system FROM public.campaigns c WHERE c.id = NEW.campaign_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF campaign_system IS DISTINCT FROM NEW.system_id THEN
    RAISE EXCEPTION 'This character was made for a different game than this campaign';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_character_campaign_game() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER characters_guard_campaign_game BEFORE INSERT OR UPDATE OF campaign_id, system_id ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.guard_character_campaign_game();

CREATE POLICY "Members read their campaign's game" ON public.game_systems FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.campaigns c WHERE c.system_id = game_systems.id AND public.is_campaign_member(c.id, (SELECT auth.uid()))));