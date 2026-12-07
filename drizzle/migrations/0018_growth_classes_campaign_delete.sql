ALTER TABLE public.characters ADD COLUMN classes text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.characters ADD COLUMN alignment text NOT NULL DEFAULT 'neutral' CHECK (alignment IN ('neutral', 'orthodox', 'demonic'));
ALTER TABLE public.characters ADD COLUMN growth jsonb NOT NULL DEFAULT '{}'::jsonb;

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
  IF (NEW.strength, NEW.dexterity, NEW.constitution, NEW.intelligence, NEW.wisdom, NEW.charisma,
      NEW.max_hp, NEW.max_ki, NEW.realm, NEW.stage, NEW.fighting_mastery, NEW.shadow_mastery,
      NEW.gold, NEW.silver, NEW.copper, NEW.spirit_stones, NEW.martial_path, NEW.system_id, NEW.custom_stats,
      NEW.body_weight, NEW.race, NEW.height, NEW.power, NEW.traits, NEW.proficiencies, NEW.classes, NEW.alignment)
     IS DISTINCT FROM
     (OLD.strength, OLD.dexterity, OLD.constitution, OLD.intelligence, OLD.wisdom, OLD.charisma,
      OLD.max_hp, OLD.max_ki, OLD.realm, OLD.stage, OLD.fighting_mastery, OLD.shadow_mastery,
      OLD.gold, OLD.silver, OLD.copper, OLD.spirit_stones, OLD.martial_path, OLD.system_id, OLD.custom_stats,
      OLD.body_weight, OLD.race, OLD.height, OLD.power, OLD.traits, OLD.proficiencies, OLD.classes, OLD.alignment) THEN
    RAISE EXCEPTION 'Only the Dungeon Master can change these statistics while the character is in a campaign';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.log_character_additions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := auth.uid(); pair record;
BEGIN
  IF NEW.campaign_id IS NULL OR uid IS NULL OR public.is_campaign_dm(NEW.campaign_id, uid) THEN RETURN NEW; END IF;
  IF OLD.campaign_id IS NULL THEN
    INSERT INTO public.campaign_activity (campaign_id, character_id, character_name, summary)
    VALUES (NEW.campaign_id, NEW.id, NEW.name, 'entered the campaign');
    RETURN NEW;
  END IF;
  FOR pair IN
    SELECT * FROM (VALUES
      ('item', OLD.inventory, NEW.inventory),
      ('technique', OLD.techniques, NEW.techniques),
      ('shadow', OLD.shadows, NEW.shadows),
      ('bond', OLD.relationships, NEW.relationships),
      ('faction', OLD.factions, NEW.factions),
      ('mastery', OLD.growth -> 'masteries', NEW.growth -> 'masteries')
    ) AS v(label, old_list, new_list)
  LOOP
    IF pair.new_list IS DISTINCT FROM pair.old_list AND jsonb_typeof(pair.new_list) = 'array' THEN
      INSERT INTO public.campaign_activity (campaign_id, character_id, character_name, summary)
      SELECT NEW.campaign_id, NEW.id, NEW.name,
             'added ' || CASE WHEN pair.label = 'item' THEN coalesce(e->>'kind', 'item') ELSE pair.label END
             || ': ' || left(coalesce(e->>'name', 'unnamed'), 80)
      FROM jsonb_array_elements(pair.new_list) e
      WHERE NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(pair.old_list) = 'array' THEN pair.old_list ELSE '[]'::jsonb END) o
        WHERE o->>'id' = e->>'id');
    END IF;
  END LOOP;
  RETURN NEW;
END $function$;

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_id_idx ON public.notifications (user_id, created_at DESC);
GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People read their own notices" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "People dismiss their own notices" ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.delete_campaign(_campaign_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE uid uuid := auth.uid(); camp public.campaigns; dm_name text;
BEGIN
  SELECT * INTO camp FROM public.campaigns WHERE id = _campaign_id;
  IF camp.id IS NULL OR uid IS NULL OR camp.dm_id <> uid THEN
    RAISE EXCEPTION 'Only the Dungeon Master can delete this campaign' USING ERRCODE = '42501';
  END IF;
  SELECT display_name INTO dm_name FROM public.profiles WHERE id = uid;
  INSERT INTO public.notifications (user_id, body)
  SELECT DISTINCT who.user_id,
         'The campaign "' || left(camp.name, 80) || '" was deleted by its Dungeon Master'
         || CASE WHEN dm_name IS NULL THEN '' ELSE ' (' || dm_name || ')' END
         || '. Your characters were released and are still in your list.'
  FROM (SELECT m.user_id FROM public.campaign_members m WHERE m.campaign_id = _campaign_id
        UNION SELECT c.owner_id FROM public.characters c WHERE c.campaign_id = _campaign_id) who
  WHERE who.user_id <> uid;
  PERFORM set_config('app.bypass_character_guard', 'on', true);
  UPDATE public.characters SET campaign_id = NULL WHERE campaign_id = _campaign_id;
  PERFORM set_config('app.bypass_character_guard', 'off', true);
  DELETE FROM public.campaigns WHERE id = _campaign_id;
END $function$;
REVOKE EXECUTE ON FUNCTION public.delete_campaign(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_campaign(uuid) TO authenticated;