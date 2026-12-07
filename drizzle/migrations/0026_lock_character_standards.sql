CREATE OR REPLACE FUNCTION public.guard_character_rewards_lock()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.growth -> 'rewardsLocked' = 'true'::jsonb
     AND (NEW.growth -> 'rewards' IS DISTINCT FROM OLD.growth -> 'rewards'
          OR NEW.growth -> 'rewardsLocked' IS DISTINCT FROM 'true'::jsonb) THEN
    RAISE EXCEPTION 'The standards of this character were set at the start and cannot be changed.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER characters_guard_rewards_lock
BEFORE UPDATE OF growth ON public.characters
FOR EACH ROW EXECUTE FUNCTION public.guard_character_rewards_lock();