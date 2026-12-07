CREATE TABLE public.moderation_strikes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('inappropriate', 'pornography')),
  reason text NOT NULL DEFAULT '',
  banned_until timestamptz,
  permanent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX moderation_strikes_user_idx ON public.moderation_strikes (user_id, created_at DESC);
GRANT SELECT ON public.moderation_strikes TO authenticated;
GRANT ALL ON public.moderation_strikes TO service_role;
ALTER TABLE public.moderation_strikes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players see their own strikes, the owner sees all" ON public.moderation_strikes FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR public.has_role((select auth.uid()), 'owner'::public.app_role));

CREATE OR REPLACE FUNCTION public.is_banned(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.moderation_strikes s
                 WHERE s.user_id = _user_id AND (s.permanent OR s.banned_until > now()))
$$;
REVOKE EXECUTE ON FUNCTION public.is_banned(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_banned(uuid) TO authenticated, service_role;

CREATE POLICY "Banned players are locked out" ON public.characters AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (select public.is_banned((select auth.uid())))) WITH CHECK (NOT (select public.is_banned((select auth.uid()))));
CREATE POLICY "Banned players are locked out" ON public.campaigns AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (select public.is_banned((select auth.uid())))) WITH CHECK (NOT (select public.is_banned((select auth.uid()))));
CREATE POLICY "Banned players are locked out" ON public.messages AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (select public.is_banned((select auth.uid())))) WITH CHECK (NOT (select public.is_banned((select auth.uid()))));
CREATE POLICY "Banned players are locked out" ON public.game_systems AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (select public.is_banned((select auth.uid())))) WITH CHECK (NOT (select public.is_banned((select auth.uid()))));

DROP POLICY "Portraits of characters you can see" ON storage.objects;
DROP POLICY "Players read their own portrait files" ON storage.objects;
DROP POLICY "Players upload portraits to their own folder" ON storage.objects;
DROP POLICY "Players replace their own portraits" ON storage.objects;
DROP POLICY "Players delete their own portraits" ON storage.objects;