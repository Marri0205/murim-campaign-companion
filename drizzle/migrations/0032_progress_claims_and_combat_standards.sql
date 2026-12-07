CREATE TABLE public.progress_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  dm_id uuid NOT NULL,
  character_name text NOT NULL DEFAULT '',
  what text NOT NULL,
  amount integer NOT NULL CHECK (amount BETWEEN 1 AND 1000000),
  unit text NOT NULL DEFAULT 'EXP',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'refused')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '60 minutes'),
  resolved_at timestamptz
);
CREATE INDEX progress_claims_character_idx ON public.progress_claims (character_id, created_at DESC);
CREATE INDEX progress_claims_campaign_idx ON public.progress_claims (campaign_id);
CREATE INDEX progress_claims_dm_idx ON public.progress_claims (dm_id, status, expires_at);
CREATE INDEX progress_claims_user_idx ON public.progress_claims (user_id);
GRANT SELECT ON public.progress_claims TO authenticated;
GRANT ALL ON public.progress_claims TO service_role;
ALTER TABLE public.progress_claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players and their Dungeon Master read progress requests" ON public.progress_claims FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR dm_id = (select auth.uid()));
CREATE POLICY "Banned players are locked out" ON public.progress_claims AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (select public.is_banned((select auth.uid())))) WITH CHECK (NOT (select public.is_banned((select auth.uid()))));

CREATE OR REPLACE FUNCTION public.guard_character_rewards_lock()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.growth -> 'rewardsLocked' = 'true'::jsonb
     AND ((NEW.growth -> 'rewards') - 'combat' IS DISTINCT FROM (OLD.growth -> 'rewards') - 'combat'
          OR (OLD.growth -> 'rewards' ? 'combat' AND NEW.growth -> 'rewards' -> 'combat' IS DISTINCT FROM OLD.growth -> 'rewards' -> 'combat')
          OR NEW.growth -> 'rewardsLocked' IS DISTINCT FROM 'true'::jsonb) THEN
    RAISE EXCEPTION 'The standards of this character were set at the start and cannot be changed.';
  END IF;
  RETURN NEW;
END;
$$;