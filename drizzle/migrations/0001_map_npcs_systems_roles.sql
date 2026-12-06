-- ===== roles =====
CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE TABLE public.admin_code_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_code_attempts_user_idx ON public.admin_code_attempts (user_id, created_at DESC);
GRANT ALL ON public.admin_code_attempts TO service_role;
ALTER TABLE public.admin_code_attempts ENABLE ROW LEVEL SECURITY;

-- ===== custom rule sets =====
CREATE TABLE public.game_systems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  hp_label text NOT NULL DEFAULT 'HP',
  energy_label text NOT NULL DEFAULT 'Ki',
  stats jsonb NOT NULL DEFAULT '[]'::jsonb,
  tiers jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX game_systems_owner_idx ON public.game_systems (owner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.game_systems TO authenticated;
GRANT ALL ON public.game_systems TO service_role;
ALTER TABLE public.game_systems ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read rule sets" ON public.game_systems FOR SELECT TO authenticated USING (true);
CREATE POLICY "Creators add rule sets" ON public.game_systems FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Owner updates rule set" ON public.game_systems FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Owner deletes rule set" ON public.game_systems FOR DELETE TO authenticated USING (owner_id = auth.uid());

ALTER TABLE public.characters ADD COLUMN system_id uuid REFERENCES public.game_systems(id) ON DELETE SET NULL;
ALTER TABLE public.characters ADD COLUMN custom_stats jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX characters_system_id_idx ON public.characters (system_id);

CREATE OR REPLACE FUNCTION public.guard_character_insert()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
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
  NEW.realm := 1; NEW.stage := 1; NEW.fighting_mastery := 0; NEW.shadow_mastery := 0;
  NEW.gold := 0; NEW.silver := 0; NEW.copper := 0; NEW.spirit_stones := 0;
  NEW.shadows := '[]'::jsonb; NEW.inventory := '[]'::jsonb;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_character_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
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
      NEW.gold, NEW.silver, NEW.copper, NEW.spirit_stones, NEW.martial_path, NEW.system_id, NEW.custom_stats)
     IS DISTINCT FROM
     (OLD.strength, OLD.dexterity, OLD.constitution, OLD.intelligence, OLD.wisdom, OLD.charisma,
      OLD.max_hp, OLD.max_ki, OLD.realm, OLD.stage, OLD.fighting_mastery, OLD.shadow_mastery,
      OLD.gold, OLD.silver, OLD.copper, OLD.spirit_stones, OLD.martial_path, OLD.system_id, OLD.custom_stats) THEN
    RAISE EXCEPTION 'Only the Dungeon Master can change these statistics while the character is in a campaign';
  END IF;
  RETURN NEW;
END $$;

-- ===== map =====
CREATE TABLE public.campaign_maps (
  campaign_id uuid PRIMARY KEY REFERENCES public.campaigns(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Unnamed ground',
  description text NOT NULL DEFAULT '',
  cols integer NOT NULL DEFAULT 24 CHECK (cols BETWEEN 4 AND 40),
  rows integer NOT NULL DEFAULT 16 CHECK (rows BETWEEN 4 AND 40),
  tiles text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.npcs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL DEFAULT '',
  personality text NOT NULL DEFAULT '',
  thoughts text NOT NULL DEFAULT '',
  secret text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX npcs_campaign_id_idx ON public.npcs (campaign_id);

CREATE TABLE public.map_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  character_id uuid UNIQUE REFERENCES public.characters(id) ON DELETE CASCADE,
  npc_id uuid REFERENCES public.npcs(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'npc' CHECK (kind IN ('pc', 'npc')),
  name text NOT NULL,
  x integer NOT NULL DEFAULT 0 CHECK (x BETWEEN 0 AND 39),
  y integer NOT NULL DEFAULT 0 CHECK (y BETWEEN 0 AND 39),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX map_tokens_campaign_id_idx ON public.map_tokens (campaign_id);
CREATE INDEX map_tokens_npc_id_idx ON public.map_tokens (npc_id);

CREATE OR REPLACE FUNCTION public.owns_campaign_character(_character_id uuid, _campaign_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.characters c
                 WHERE c.id = _character_id AND c.campaign_id = _campaign_id AND c.owner_id = _user_id)
$$;
REVOKE EXECUTE ON FUNCTION public.owns_campaign_character(uuid, uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owns_campaign_character(uuid, uuid, uuid) TO authenticated, service_role;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['campaign_maps', 'npcs', 'map_tokens'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "DM inserts" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_campaign_dm(campaign_id, auth.uid()))', t);
    EXECUTE format('CREATE POLICY "DM updates" ON public.%I FOR UPDATE TO authenticated USING (public.is_campaign_dm(campaign_id, auth.uid())) WITH CHECK (public.is_campaign_dm(campaign_id, auth.uid()))', t);
    EXECUTE format('CREATE POLICY "DM deletes" ON public.%I FOR DELETE TO authenticated USING (public.is_campaign_dm(campaign_id, auth.uid()))', t);
  END LOOP;
END $$;
CREATE POLICY "Members read map" ON public.campaign_maps FOR SELECT TO authenticated USING (public.is_campaign_member(campaign_id, auth.uid()));
CREATE POLICY "Members read tokens" ON public.map_tokens FOR SELECT TO authenticated USING (public.is_campaign_member(campaign_id, auth.uid()));
CREATE POLICY "DM reads npcs" ON public.npcs FOR SELECT TO authenticated USING (public.is_campaign_dm(campaign_id, auth.uid()));
CREATE POLICY "Player places own token" ON public.map_tokens FOR INSERT TO authenticated
  WITH CHECK (kind = 'pc' AND npc_id IS NULL AND public.owns_campaign_character(character_id, campaign_id, auth.uid()));
CREATE POLICY "Player moves own token" ON public.map_tokens FOR UPDATE TO authenticated
  USING (kind = 'pc' AND public.owns_campaign_character(character_id, campaign_id, auth.uid()))
  WITH CHECK (kind = 'pc' AND npc_id IS NULL AND public.owns_campaign_character(character_id, campaign_id, auth.uid()));
CREATE POLICY "Player removes own token" ON public.map_tokens FOR DELETE TO authenticated
  USING (kind = 'pc' AND public.owns_campaign_character(character_id, campaign_id, auth.uid()));

CREATE OR REPLACE FUNCTION public.remove_campaign_member(_campaign_id uuid, _user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT (uid = _user_id OR public.is_campaign_dm(_campaign_id, uid)) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  DELETE FROM public.map_tokens WHERE campaign_id = _campaign_id
    AND character_id IN (SELECT id FROM public.characters WHERE owner_id = _user_id);
  DELETE FROM public.combatants WHERE campaign_id = _campaign_id
    AND character_id IN (SELECT id FROM public.characters WHERE owner_id = _user_id);
  PERFORM set_config('app.bypass_character_guard', 'on', true);
  UPDATE public.characters SET campaign_id = NULL WHERE campaign_id = _campaign_id AND owner_id = _user_id;
  PERFORM set_config('app.bypass_character_guard', 'off', true);
  DELETE FROM public.campaign_members WHERE campaign_id = _campaign_id AND user_id = _user_id;
END $$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.campaign_maps, public.npcs, public.map_tokens;