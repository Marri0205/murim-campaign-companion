ALTER TABLE public.characters
  ADD COLUMN bio jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN condition jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN portrait_path text NOT NULL DEFAULT '';

ALTER TABLE public.characters ADD CONSTRAINT characters_bio_size CHECK (pg_column_size(bio) < 40000);
ALTER TABLE public.characters ADD CONSTRAINT characters_condition_size CHECK (pg_column_size(condition) < 40000);
ALTER TABLE public.characters ADD CONSTRAINT characters_portrait_path_len CHECK (char_length(portrait_path) <= 300);

CREATE OR REPLACE FUNCTION public.guard_character_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NEW.system_id IS NULL THEN
    NEW.custom_stats := '{}'::jsonb;
    IF public.point_buy_cost(NEW.strength) + public.point_buy_cost(NEW.dexterity) + public.point_buy_cost(NEW.constitution)
     + public.point_buy_cost(NEW.intelligence) + public.point_buy_cost(NEW.wisdom) + public.point_buy_cost(NEW.charisma) > 27 THEN
      RAISE EXCEPTION 'Starting attributes must be between 8 and 15 and cost at most 27 points';
    END IF;
  END IF;
  NEW.hp := 20; NEW.max_hp := 20; NEW.ki := 10; NEW.max_ki := 10;
  NEW.realm := 1; NEW.stage := 1; NEW.fighting_mastery := 0; NEW.shadow_mastery := 0; NEW.power := 0;
  NEW.traits := '{}'::jsonb; NEW.alt_mode := false;
  NEW.gold := 0; NEW.silver := 0; NEW.copper := 0; NEW.spirit_stones := 0;
  NEW.shadows := '[]'::jsonb; NEW.inventory := '[]'::jsonb;
  -- Everyone starts unaligned, in no faction and with nothing trained yet.
  NEW.alignment := 'neutral'; NEW.factions := '[]'::jsonb; NEW.growth := '{}'::jsonb;
  -- Nobody starts injured, under an effect or dead.
  NEW.condition := '{}'::jsonb;
  IF coalesce(array_length(NEW.classes, 1), 0) > 6 THEN RAISE EXCEPTION 'Too many classes'; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_character_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE uid uuid := auth.uid();
BEGIN
  NEW.updated_at := now();
  IF uid IS NULL OR current_setting('app.bypass_character_guard', true) = 'on' THEN RETURN NEW; END IF;
  IF NEW.owner_id <> OLD.owner_id THEN RAISE EXCEPTION 'A character cannot change owner'; END IF;
  IF OLD.campaign_id IS NOT NULL AND public.is_campaign_dm(OLD.campaign_id, uid) THEN
    IF NEW.campaign_id IS DISTINCT FROM OLD.campaign_id AND NEW.campaign_id IS NOT NULL THEN
      RAISE EXCEPTION 'A character cannot be moved to another campaign';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.campaign_id IS NULL THEN
    IF NEW.campaign_id IS NOT NULL AND NOT public.is_campaign_member(NEW.campaign_id, uid) THEN
      RAISE EXCEPTION 'Join the campaign before adding a character to it';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.campaign_id IS DISTINCT FROM OLD.campaign_id THEN
    RAISE EXCEPTION 'Leave the campaign to withdraw this character';
  END IF;
  IF OLD.condition ->> 'dead' = 'true' THEN
    RAISE EXCEPTION 'This character has died: only the Dungeon Master can change it';
  END IF;
  IF (NEW.strength, NEW.dexterity, NEW.constitution, NEW.intelligence, NEW.wisdom, NEW.charisma,
      NEW.max_hp, NEW.max_ki, NEW.realm, NEW.stage, NEW.fighting_mastery, NEW.shadow_mastery,
      NEW.gold, NEW.silver, NEW.copper, NEW.spirit_stones, NEW.martial_path, NEW.system_id, NEW.custom_stats,
      NEW.body_weight, NEW.race, NEW.height, NEW.power, NEW.traits, NEW.proficiencies, NEW.classes, NEW.alignment, NEW.prestige,
      NEW.level, NEW.next_cost, NEW.condition)
     IS DISTINCT FROM
     (OLD.strength, OLD.dexterity, OLD.constitution, OLD.intelligence, OLD.wisdom, OLD.charisma,
      OLD.max_hp, OLD.max_ki, OLD.realm, OLD.stage, OLD.fighting_mastery, OLD.shadow_mastery,
      OLD.gold, OLD.silver, OLD.copper, OLD.spirit_stones, OLD.martial_path, OLD.system_id, OLD.custom_stats,
      OLD.body_weight, OLD.race, OLD.height, OLD.power, OLD.traits, OLD.proficiencies, OLD.classes, OLD.alignment, OLD.prestige,
      OLD.level, OLD.next_cost, OLD.condition) THEN
    RAISE EXCEPTION 'Only the Dungeon Master can change these statistics while the character is in a campaign';
  END IF;
  RETURN NEW;
END $function$;

CREATE POLICY "Players read their own portrait files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'portraits' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Players upload portraits to their own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'portraits' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Players replace their own portraits" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'portraits' AND (storage.foldername(name))[1] = (select auth.uid())::text)
  WITH CHECK (bucket_id = 'portraits' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Players delete their own portraits" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'portraits' AND (storage.foldername(name))[1] = (select auth.uid())::text);