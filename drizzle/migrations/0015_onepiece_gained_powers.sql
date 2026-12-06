ALTER TABLE public.characters ADD COLUMN traits jsonb NOT NULL DEFAULT '{}'::jsonb
  CONSTRAINT characters_traits_shape CHECK (jsonb_typeof(traits) = 'object' AND octet_length(traits::text) <= 2000);
COMMENT ON COLUMN public.characters.traits IS 'Powers a character has earned in its game (One Piece: devil_fruit text, haki list), read by src/lib/power.ts.';

CREATE OR REPLACE FUNCTION public.guard_character_insert()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $function$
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
  -- Haki is earned in play, so a One Piece character starts with none.
  IF EXISTS (SELECT 1 FROM public.game_systems s WHERE s.id = NEW.system_id AND s.is_builtin AND s.theme = 'onepiece') THEN
    NEW.ki := 0; NEW.max_ki := 0;
  END IF;
  NEW.realm := 1; NEW.stage := 1; NEW.fighting_mastery := 0; NEW.shadow_mastery := 0; NEW.power := 0;
  NEW.traits := '{}'::jsonb;
  NEW.gold := 0; NEW.silver := 0; NEW.copper := 0; NEW.spirit_stones := 0;
  NEW.shadows := '[]'::jsonb; NEW.inventory := '[]'::jsonb;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_character_update()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $function$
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
      NEW.body_weight, NEW.race, NEW.height, NEW.power, NEW.traits)
     IS DISTINCT FROM
     (OLD.strength, OLD.dexterity, OLD.constitution, OLD.intelligence, OLD.wisdom, OLD.charisma,
      OLD.max_hp, OLD.max_ki, OLD.realm, OLD.stage, OLD.fighting_mastery, OLD.shadow_mastery,
      OLD.gold, OLD.silver, OLD.copper, OLD.spirit_stones, OLD.martial_path, OLD.system_id, OLD.custom_stats,
      OLD.body_weight, OLD.race, OLD.height, OLD.power, OLD.traits) THEN
    RAISE EXCEPTION 'Only the Dungeon Master can change these statistics while the character is in a campaign';
  END IF;
  RETURN NEW;
END $function$;

UPDATE public.game_systems
SET stats = '[{"key":"s0_strength","label":"Strength"},{"key":"s1_speed","label":"Dexterity"},{"key":"s2_endurance","label":"Constitution"},{"key":"s5_navigation","label":"Intelligence"},{"key":"s3_willpower","label":"Wisdom"},{"key":"s6_charisma","label":"Charisma"}]'::jsonb,
    description = 'Pirate crews and bounties on the Grand Line. Haki and Devil Fruits are earned in play.'
WHERE is_builtin AND theme = 'onepiece';

UPDATE public.characters c SET ki = 0, max_ki = 0
FROM public.game_systems s
WHERE s.id = c.system_id AND s.is_builtin AND s.theme = 'onepiece' AND c.max_ki = 10 AND c.ki = 10;