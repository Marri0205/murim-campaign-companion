CREATE TABLE public.social_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  friend_code text NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  show_online boolean NOT NULL DEFAULT true,
  ghost_mode boolean NOT NULL DEFAULT false,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.social_settings TO authenticated;
GRANT UPDATE (show_online, ghost_mode) ON public.social_settings TO authenticated;
GRANT ALL ON public.social_settings TO service_role;
ALTER TABLE public.social_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own settings" ON public.social_settings FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Change own settings" ON public.social_settings FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TABLE public.friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_id <> addressee_id)
);
CREATE UNIQUE INDEX friendships_pair_idx ON public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
CREATE INDEX friendships_requester_idx ON public.friendships (requester_id);
CREATE INDEX friendships_addressee_idx ON public.friendships (addressee_id);
GRANT SELECT, DELETE ON public.friendships TO authenticated;
GRANT ALL ON public.friendships TO service_role;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own friendships" ON public.friendships FOR SELECT TO authenticated USING ((SELECT auth.uid()) IN (requester_id, addressee_id));
CREATE POLICY "Remove own friendships" ON public.friendships FOR DELETE TO authenticated USING ((SELECT auth.uid()) IN (requester_id, addressee_id));

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX messages_sender_idx ON public.messages (sender_id, created_at);
CREATE INDEX messages_recipient_idx ON public.messages (recipient_id, created_at);

-- Who may write to whom: friends, makers of public games, the owner (admins only), and anyone who wrote to you first.
CREATE FUNCTION public.can_message(_from uuid, _to uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT _from IS NOT NULL AND _to IS NOT NULL AND _from <> _to AND (
    EXISTS (SELECT 1 FROM public.friendships f WHERE f.status = 'accepted'
            AND ((f.requester_id = _from AND f.addressee_id = _to) OR (f.requester_id = _to AND f.addressee_id = _from)))
    OR EXISTS (SELECT 1 FROM public.game_systems g WHERE g.owner_id = _to AND g.is_public AND NOT g.is_builtin)
    OR (public.has_role(_to, 'owner'::public.app_role) AND public.has_role(_from, 'admin'::public.app_role))
    OR public.has_role(_from, 'owner'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.messages m WHERE m.sender_id = _to AND m.recipient_id = _from)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.can_message(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_message(uuid, uuid) TO authenticated, service_role;

GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own messages" ON public.messages FOR SELECT TO authenticated USING ((SELECT auth.uid()) IN (sender_id, recipient_id));
CREATE POLICY "Send allowed messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = (SELECT auth.uid()) AND read_at IS NULL AND public.can_message((SELECT auth.uid()), recipient_id));

CREATE FUNCTION public.mark_messages_read(_from uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.messages SET read_at = now() WHERE recipient_id = auth.uid() AND sender_id = _from AND read_at IS NULL
$$;
REVOKE EXECUTE ON FUNCTION public.mark_messages_read(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_messages_read(uuid) TO authenticated;

-- Marks the signed-in person as here now, creating their settings the first time.
CREATE FUNCTION public.touch_presence() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.social_settings (user_id) SELECT auth.uid() WHERE auth.uid() IS NOT NULL
  ON CONFLICT (user_id) DO UPDATE SET last_seen_at = now()
$$;
REVOKE EXECUTE ON FUNCTION public.touch_presence() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.touch_presence() TO authenticated;

CREATE FUNCTION public.request_friend(_code text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  me uuid := auth.uid();
  other uuid;
  existing public.friendships;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  SELECT s.user_id INTO other FROM public.social_settings s WHERE s.friend_code = upper(trim(_code));
  IF other IS NULL THEN RETURN 'not_found'; END IF;
  IF other = me THEN RETURN 'self'; END IF;
  SELECT * INTO existing FROM public.friendships f
    WHERE (f.requester_id = me AND f.addressee_id = other) OR (f.requester_id = other AND f.addressee_id = me);
  IF existing.id IS NULL THEN
    INSERT INTO public.friendships (requester_id, addressee_id) VALUES (me, other);
    RETURN 'requested';
  ELSIF existing.status = 'accepted' THEN RETURN 'already';
  ELSIF existing.addressee_id = me THEN
    UPDATE public.friendships SET status = 'accepted' WHERE id = existing.id;
    RETURN 'accepted';
  END IF;
  RETURN 'pending';
END $$;
REVOKE EXECUTE ON FUNCTION public.request_friend(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.request_friend(text) TO authenticated;

CREATE FUNCTION public.accept_friend(_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.friendships SET status = 'accepted' WHERE id = _id AND addressee_id = auth.uid() AND status = 'pending'
$$;
REVOKE EXECUTE ON FUNCTION public.accept_friend(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_friend(uuid) TO authenticated;

-- Everyone the signed-in person can see in Messages. "online" is true only for an accepted friend
-- who allows it and is not in ghost mode, so the privacy rule lives here, not on the screen.
CREATE FUNCTION public.my_contacts() RETURNS TABLE (
  user_id uuid, display_name text, relation text, friendship_id uuid, online boolean,
  is_owner boolean, is_creator boolean, can_message boolean, unread integer, last_at timestamptz
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH me AS (SELECT auth.uid() AS id),
  f AS (
    SELECT fr.id, CASE WHEN fr.requester_id = me.id THEN fr.addressee_id ELSE fr.requester_id END AS other,
      CASE WHEN fr.status = 'accepted' THEN 'friend' WHEN fr.requester_id = me.id THEN 'outgoing' ELSE 'incoming' END AS relation
    FROM public.friendships fr, me WHERE me.id IN (fr.requester_id, fr.addressee_id)
  ),
  m AS (
    SELECT CASE WHEN ms.sender_id = me.id THEN ms.recipient_id ELSE ms.sender_id END AS other,
      max(ms.created_at) AS last_at,
      (count(*) FILTER (WHERE ms.recipient_id = me.id AND ms.read_at IS NULL))::integer AS unread
    FROM public.messages ms, me WHERE me.id IN (ms.sender_id, ms.recipient_id) GROUP BY 1
  ),
  o AS (
    SELECT ur.user_id AS other FROM public.user_roles ur, me
    WHERE ur.role = 'owner'::public.app_role AND ur.user_id <> me.id AND public.has_role(me.id, 'admin'::public.app_role)
  ),
  cr AS (
    SELECT DISTINCT g.owner_id AS other FROM public.game_systems g, me
    WHERE g.is_public AND NOT g.is_builtin AND g.owner_id <> me.id
  ),
  ids AS (SELECT other FROM f UNION SELECT other FROM m UNION SELECT other FROM o UNION SELECT other FROM cr)
  SELECT p.id, p.display_name, COALESCE(f.relation, 'none'), f.id,
    COALESCE(f.relation = 'friend' AND s.show_online AND NOT s.ghost_mode AND s.last_seen_at > now() - interval '5 minutes', false),
    public.has_role(p.id, 'owner'::public.app_role),
    EXISTS (SELECT 1 FROM cr WHERE cr.other = p.id),
    public.can_message((SELECT id FROM me), p.id),
    COALESCE(m.unread, 0), m.last_at
  FROM ids
  JOIN public.profiles p ON p.id = ids.other
  LEFT JOIN f ON f.other = p.id
  LEFT JOIN m ON m.other = p.id
  LEFT JOIN public.social_settings s ON s.user_id = p.id
$$;
REVOKE EXECUTE ON FUNCTION public.my_contacts() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_contacts() TO authenticated;

-- Free solo play: only by a solo code from the owner or the owner's personal approval.
CREATE TABLE public.solo_grants (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('code', 'owner')),
  granted_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.solo_grants TO authenticated;
GRANT ALL ON public.solo_grants TO service_role;
ALTER TABLE public.solo_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own grant or owner" ON public.solo_grants FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.has_role((SELECT auth.uid()), 'owner'::public.app_role));

CREATE TABLE public.solo_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_by uuid,
  used_at timestamptz
);
GRANT ALL ON public.solo_codes TO service_role;
ALTER TABLE public.solo_codes ENABLE ROW LEVEL SECURITY;