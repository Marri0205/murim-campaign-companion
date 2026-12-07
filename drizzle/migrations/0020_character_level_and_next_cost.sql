ALTER TABLE public.characters ADD COLUMN level integer NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 100);
ALTER TABLE public.characters ADD COLUMN next_cost bigint CHECK (next_cost IS NULL OR next_cost BETWEEN 1 AND 1000000000000000);

UPDATE public.characters SET level = LEAST(40, GREATEST(1, (growth ->> 'level')::numeric::int))
  WHERE growth ->> 'level' ~ '^[0-9]{1,4}$';

UPDATE public.characters c SET level = GREATEST(c.level, LEAST(14, floor(log(c.power::numeric))::int))
  FROM public.game_systems g
  WHERE g.id = c.system_id AND g.is_builtin AND g.theme = 'dragonball' AND c.power >= 100;

UPDATE public.characters c SET level = GREATEST(c.level, LEAST(27, 2 + floor(ln((c.max_ki + c.power)::numeric / 500) / ln(3::numeric))::int))
  FROM public.game_systems g
  WHERE g.id = c.system_id AND g.is_builtin AND g.theme = 'transformers' AND (c.max_ki + c.power) >= 500;

CREATE OR REPLACE FUNCTION public.guard_character_level_start()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN NEW.level := 1; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER characters_level_start BEFORE INSERT ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.guard_character_level_start();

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
      NEW.body_weight, NEW.race, NEW.height, NEW.power, NEW.traits, NEW.proficiencies, NEW.classes, NEW.alignment, NEW.prestige,
      NEW.level, NEW.next_cost)
     IS DISTINCT FROM
     (OLD.strength, OLD.dexterity, OLD.constitution, OLD.intelligence, OLD.wisdom, OLD.charisma,
      OLD.max_hp, OLD.max_ki, OLD.realm, OLD.stage, OLD.fighting_mastery, OLD.shadow_mastery,
      OLD.gold, OLD.silver, OLD.copper, OLD.spirit_stones, OLD.martial_path, OLD.system_id, OLD.custom_stats,
      OLD.body_weight, OLD.race, OLD.height, OLD.power, OLD.traits, OLD.proficiencies, OLD.classes, OLD.alignment, OLD.prestige,
      OLD.level, OLD.next_cost) THEN
    RAISE EXCEPTION 'Only the Dungeon Master can change these statistics while the character is in a campaign';
  END IF;
  RETURN NEW;
END $function$;