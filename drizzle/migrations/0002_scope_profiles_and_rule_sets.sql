DROP POLICY "Signed-in users can read profiles" ON public.profiles;
CREATE POLICY "Own and campaign profiles" ON public.profiles FOR SELECT TO authenticated USING (
  id = (SELECT auth.uid())
  OR EXISTS (SELECT 1 FROM public.campaign_members m WHERE m.user_id = profiles.id AND public.is_campaign_member(m.campaign_id, (SELECT auth.uid())))
  OR EXISTS (SELECT 1 FROM public.campaigns c WHERE c.dm_id = profiles.id AND public.is_campaign_member(c.id, (SELECT auth.uid())))
);
DROP POLICY "Signed-in users read rule sets" ON public.game_systems;
CREATE POLICY "Own and campaign rule sets" ON public.game_systems FOR SELECT TO authenticated USING (
  owner_id = (SELECT auth.uid())
  OR EXISTS (SELECT 1 FROM public.campaign_members m WHERE m.user_id = game_systems.owner_id AND public.is_campaign_member(m.campaign_id, (SELECT auth.uid())))
  OR EXISTS (SELECT 1 FROM public.campaigns c WHERE c.dm_id = game_systems.owner_id AND public.is_campaign_member(c.id, (SELECT auth.uid())))
  OR EXISTS (SELECT 1 FROM public.characters c WHERE c.system_id = game_systems.id AND (c.owner_id = (SELECT auth.uid()) OR public.is_campaign_member(c.campaign_id, (SELECT auth.uid()))))
);
CREATE FUNCTION public.guard_character_system_access() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NEW.system_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.system_id IS NOT DISTINCT FROM OLD.system_id THEN RETURN NEW; END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.game_systems s WHERE s.id = NEW.system_id) THEN
    RAISE EXCEPTION 'This rule set is not available to you' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_character_system_access() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER characters_guard_system_access BEFORE INSERT OR UPDATE OF system_id ON public.characters FOR EACH ROW EXECUTE FUNCTION public.guard_character_system_access();