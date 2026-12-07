ALTER TABLE public.characters ADD COLUMN prestige integer NOT NULL DEFAULT 0 CHECK (prestige BETWEEN 0 AND 1000000);
COMMENT ON COLUMN public.characters.shadows IS 'DEPRECATED: the shadow army was removed from every game';
COMMENT ON COLUMN public.characters.shadow_mastery IS 'DEPRECATED: the shadow army was removed from every game';

CREATE OR REPLACE FUNCTION public.guard_character_prestige_start()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN NEW.prestige := 0; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER characters_prestige_start BEFORE INSERT ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.guard_character_prestige_start();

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
      NEW.body_weight, NEW.race, NEW.height, NEW.power, NEW.traits, NEW.proficiencies, NEW.classes, NEW.alignment, NEW.prestige)
     IS DISTINCT FROM
     (OLD.strength, OLD.dexterity, OLD.constitution, OLD.intelligence, OLD.wisdom, OLD.charisma,
      OLD.max_hp, OLD.max_ki, OLD.realm, OLD.stage, OLD.fighting_mastery, OLD.shadow_mastery,
      OLD.gold, OLD.silver, OLD.copper, OLD.spirit_stones, OLD.martial_path, OLD.system_id, OLD.custom_stats,
      OLD.body_weight, OLD.race, OLD.height, OLD.power, OLD.traits, OLD.proficiencies, OLD.classes, OLD.alignment, OLD.prestige) THEN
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
          CASE WHEN jsonb_typeof(pair.new_list) = 'array' AND jsonb_typeof(pair.old_list) = 'array' THEN pair.old_list ELSE '[]'::jsonb END) o
        WHERE o->>'id' = e->>'id');
    END IF;
  END LOOP;
  RETURN NEW;
END $function$;