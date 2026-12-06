DROP POLICY "Creators add rule sets" ON public.game_systems;
CREATE POLICY "Creators add rule sets" ON public.game_systems FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()) AND NOT is_builtin);
COMMENT ON TABLE public.purchases IS 'DEPRECATED: private custom games are free; no one-time unlock is sold';