-- ===== saved maps (Dungeon Master library) =====
CREATE TABLE public.saved_maps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Unnamed ground',
  description text NOT NULL DEFAULT '',
  cols integer NOT NULL DEFAULT 24 CHECK (cols BETWEEN 4 AND 40),
  rows integer NOT NULL DEFAULT 16 CHECK (rows BETWEEN 4 AND 40),
  tiles text NOT NULL DEFAULT '',
  secrets jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_maps_campaign_id_idx ON public.saved_maps (campaign_id);

-- ===== hidden things on the map =====
CREATE TABLE public.map_secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  title text NOT NULL,
  detail text NOT NULL DEFAULT '',
  skill text NOT NULL DEFAULT 'perception',
  dc integer NOT NULL DEFAULT 12 CHECK (dc BETWEEN 1 AND 40),
  x integer NOT NULL DEFAULT 0 CHECK (x BETWEEN 0 AND 39),
  y integer NOT NULL DEFAULT 0 CHECK (y BETWEEN 0 AND 39),
  radius integer NOT NULL DEFAULT 5 CHECK (radius BETWEEN 0 AND 60),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX map_secrets_campaign_id_idx ON public.map_secrets (campaign_id);

CREATE TABLE public.secret_discoveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  secret_id uuid NOT NULL REFERENCES public.map_secrets(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  title text NOT NULL,
  detail text NOT NULL DEFAULT '',
  x integer NOT NULL DEFAULT 0,
  y integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (secret_id, character_id)
);
CREATE INDEX secret_discoveries_campaign_id_idx ON public.secret_discoveries (campaign_id);
CREATE INDEX secret_discoveries_character_id_idx ON public.secret_discoveries (character_id);

-- ===== activity log =====
CREATE TABLE public.campaign_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  character_id uuid REFERENCES public.characters(id) ON DELETE CASCADE,
  character_name text NOT NULL DEFAULT '',
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campaign_activity_campaign_id_idx ON public.campaign_activity (campaign_id, created_at DESC);
CREATE INDEX campaign_activity_character_id_idx ON public.campaign_activity (character_id);

-- ===== story =====
CREATE TABLE public.story_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX story_entries_campaign_id_idx ON public.story_entries (campaign_id, created_at);

-- ===== grants and Dungeon Master access =====
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['saved_maps', 'map_secrets', 'secret_discoveries', 'campaign_activity', 'story_entries'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "DM reads" ON public.%I FOR SELECT TO authenticated USING (public.is_campaign_dm(campaign_id, auth.uid()))', t);
    EXECUTE format('CREATE POLICY "DM deletes" ON public.%I FOR DELETE TO authenticated USING (public.is_campaign_dm(campaign_id, auth.uid()))', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['saved_maps', 'map_secrets', 'secret_discoveries', 'story_entries'] LOOP
    EXECUTE format('CREATE POLICY "DM inserts" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_campaign_dm(campaign_id, auth.uid()))', t);
    EXECUTE format('CREATE POLICY "DM updates" ON public.%I FOR UPDATE TO authenticated USING (public.is_campaign_dm(campaign_id, auth.uid())) WITH CHECK (public.is_campaign_dm(campaign_id, auth.uid()))', t);
  END LOOP;
END $$;

CREATE POLICY "Player reads own discoveries" ON public.secret_discoveries FOR SELECT TO authenticated
  USING (public.owns_campaign_character(character_id, campaign_id, auth.uid()));
CREATE POLICY "Members read revealed story" ON public.story_entries FOR SELECT TO authenticated
  USING (published AND public.is_campaign_member(campaign_id, auth.uid()));

-- ===== NPC belongings =====
ALTER TABLE public.npcs ADD COLUMN items jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ===== mounts and summons on the map =====
ALTER TABLE public.map_tokens ADD COLUMN owner_character_id uuid REFERENCES public.characters(id) ON DELETE CASCADE;
CREATE INDEX map_tokens_owner_character_id_idx ON public.map_tokens (owner_character_id);
ALTER TABLE public.map_tokens DROP CONSTRAINT IF EXISTS map_tokens_kind_check;
ALTER TABLE public.map_tokens ADD CONSTRAINT map_tokens_kind_check CHECK (kind IN ('pc', 'npc', 'mount', 'summon'));

CREATE POLICY "Player places own mount or summon" ON public.map_tokens FOR INSERT TO authenticated
  WITH CHECK (kind IN ('mount', 'summon') AND npc_id IS NULL AND character_id IS NULL
    AND public.owns_campaign_character(owner_character_id, campaign_id, auth.uid()));
CREATE POLICY "Player moves own mount or summon" ON public.map_tokens FOR UPDATE TO authenticated
  USING (kind IN ('mount', 'summon') AND public.owns_campaign_character(owner_character_id, campaign_id, auth.uid()))
  WITH CHECK (kind IN ('mount', 'summon') AND npc_id IS NULL AND character_id IS NULL
    AND public.owns_campaign_character(owner_character_id, campaign_id, auth.uid()));
CREATE POLICY "Player removes own mount or summon" ON public.map_tokens FOR DELETE TO authenticated
  USING (kind IN ('mount', 'summon') AND public.owns_campaign_character(owner_character_id, campaign_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.remove_campaign_member(_campaign_id uuid, _user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT (uid = _user_id OR public.is_campaign_dm(_campaign_id, uid)) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  DELETE FROM public.map_tokens WHERE campaign_id = _campaign_id
    AND (character_id IN (SELECT id FROM public.characters WHERE owner_id = _user_id)
      OR owner_character_id IN (SELECT id FROM public.characters WHERE owner_id = _user_id));
  DELETE FROM public.secret_discoveries WHERE campaign_id = _campaign_id
    AND character_id IN (SELECT id FROM public.characters WHERE owner_id = _user_id);
  DELETE FROM public.combatants WHERE campaign_id = _campaign_id
    AND character_id IN (SELECT id FROM public.characters WHERE owner_id = _user_id);
  PERFORM set_config('app.bypass_character_guard', 'on', true);
  UPDATE public.characters SET campaign_id = NULL WHERE campaign_id = _campaign_id AND owner_id = _user_id;
  PERFORM set_config('app.bypass_character_guard', 'off', true);
  DELETE FROM public.campaign_members WHERE campaign_id = _campaign_id AND user_id = _user_id;
END $$;

-- ===== log what players add to their characters =====
CREATE OR REPLACE FUNCTION public.log_character_additions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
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
      ('faction', OLD.factions, NEW.factions)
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
END $$;
REVOKE EXECUTE ON FUNCTION public.log_character_additions() FROM public, anon, authenticated;
CREATE TRIGGER characters_log_additions AFTER UPDATE ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.log_character_additions();

ALTER PUBLICATION supabase_realtime ADD TABLE public.map_secrets, public.secret_discoveries, public.campaign_activity, public.story_entries;