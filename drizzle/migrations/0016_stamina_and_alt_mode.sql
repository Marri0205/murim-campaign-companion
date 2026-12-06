ALTER TABLE public.characters ADD COLUMN alt_mode boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.characters.alt_mode IS 'Whether the character is in its alternate (vehicle) mode; the player may flip it.';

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
  NEW.realm := 1; NEW.stage := 1; NEW.fighting_mastery := 0; NEW.shadow_mastery := 0; NEW.power := 0;
  NEW.traits := '{}'::jsonb; NEW.alt_mode := false;
  NEW.gold := 0; NEW.silver := 0; NEW.copper := 0; NEW.spirit_stones := 0;
  NEW.shadows := '[]'::jsonb; NEW.inventory := '[]'::jsonb;
  RETURN NEW;
END $function$;

UPDATE public.game_systems SET energy_label = 'Stamina',
  description = 'Pirate crews and bounties on the Grand Line. Haki and Devil Fruits are earned in play; moves spend Stamina.'
WHERE is_builtin AND theme = 'onepiece';

UPDATE public.characters c SET ki = 10, max_ki = 10
FROM public.game_systems s
WHERE s.id = c.system_id AND s.is_builtin AND s.theme = 'onepiece' AND c.max_ki = 0;