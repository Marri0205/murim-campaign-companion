-- ===== profiles =====
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'Wanderer',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    left(COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
             NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
             split_part(COALESCE(NEW.email, 'Wanderer'), '@', 1)), 40)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ===== campaigns =====
CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dm_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  invite_code text NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  combat_active boolean NOT NULL DEFAULT false,
  combat_round integer NOT NULL DEFAULT 1,
  combat_turn uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campaigns_dm_id_idx ON public.campaigns (dm_id);

CREATE TABLE public.campaign_members (
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, user_id)
);
CREATE INDEX campaign_members_user_id_idx ON public.campaign_members (user_id);

CREATE OR REPLACE FUNCTION public.is_campaign_dm(_campaign_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = _campaign_id AND c.dm_id = _user_id)
$$;
CREATE OR REPLACE FUNCTION public.is_campaign_member(_campaign_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = _campaign_id AND c.dm_id = _user_id)
      OR EXISTS (SELECT 1 FROM public.campaign_members m WHERE m.campaign_id = _campaign_id AND m.user_id = _user_id)
$$;
REVOKE EXECUTE ON FUNCTION public.is_campaign_dm(uuid, uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_campaign_member(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_campaign_dm(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_campaign_member(uuid, uuid) TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaigns TO authenticated;
GRANT ALL ON public.campaigns TO service_role;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members and DM read campaign" ON public.campaigns FOR SELECT TO authenticated
  USING (dm_id = auth.uid() OR public.is_campaign_member(id, auth.uid()));
CREATE POLICY "Users create own campaigns" ON public.campaigns FOR INSERT TO authenticated WITH CHECK (dm_id = auth.uid());
CREATE POLICY "DM updates campaign" ON public.campaigns FOR UPDATE TO authenticated USING (dm_id = auth.uid()) WITH CHECK (dm_id = auth.uid());
CREATE POLICY "DM deletes campaign" ON public.campaigns FOR DELETE TO authenticated USING (dm_id = auth.uid());

GRANT SELECT ON public.campaign_members TO authenticated;
GRANT ALL ON public.campaign_members TO service_role;
ALTER TABLE public.campaign_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read membership" ON public.campaign_members FOR SELECT TO authenticated
  USING (public.is_campaign_member(campaign_id, auth.uid()));

-- ===== characters =====
CREATE TABLE public.characters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  name text NOT NULL,
  title text NOT NULL DEFAULT '',
  martial_path text NOT NULL DEFAULT 'shadow',
  backstory text NOT NULL DEFAULT '',
  strength integer NOT NULL DEFAULT 10 CHECK (strength BETWEEN 1 AND 30),
  dexterity integer NOT NULL DEFAULT 10 CHECK (dexterity BETWEEN 1 AND 30),
  constitution integer NOT NULL DEFAULT 10 CHECK (constitution BETWEEN 1 AND 30),
  intelligence integer NOT NULL DEFAULT 10 CHECK (intelligence BETWEEN 1 AND 30),
  wisdom integer NOT NULL DEFAULT 10 CHECK (wisdom BETWEEN 1 AND 30),
  charisma integer NOT NULL DEFAULT 10 CHECK (charisma BETWEEN 1 AND 30),
  hp integer NOT NULL DEFAULT 20,
  max_hp integer NOT NULL DEFAULT 20 CHECK (max_hp BETWEEN 1 AND 99999),
  ki integer NOT NULL DEFAULT 10,
  max_ki integer NOT NULL DEFAULT 10 CHECK (max_ki BETWEEN 0 AND 50000),
  realm integer NOT NULL DEFAULT 1 CHECK (realm BETWEEN 1 AND 12),
  stage integer NOT NULL DEFAULT 1 CHECK (stage BETWEEN 1 AND 4),
  fighting_mastery numeric(5,2) NOT NULL DEFAULT 0 CHECK (fighting_mastery BETWEEN 0 AND 100),
  shadow_mastery numeric(5,2) NOT NULL DEFAULT 0 CHECK (shadow_mastery BETWEEN 0 AND 100),
  gold integer NOT NULL DEFAULT 0 CHECK (gold >= 0),
  silver integer NOT NULL DEFAULT 0 CHECK (silver >= 0),
  copper integer NOT NULL DEFAULT 0 CHECK (copper >= 0),
  spirit_stones integer NOT NULL DEFAULT 0 CHECK (spirit_stones >= 0),
  techniques jsonb NOT NULL DEFAULT '[]'::jsonb,
  shadows jsonb NOT NULL DEFAULT '[]'::jsonb,
  inventory jsonb NOT NULL DEFAULT '[]'::jsonb,
  relationships jsonb NOT NULL DEFAULT '[]'::jsonb,
  factions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hp_range CHECK (hp >= 0 AND hp <= max_hp),
  CONSTRAINT ki_range CHECK (ki >= 0 AND ki <= max_ki)
);
CREATE INDEX characters_owner_id_idx ON public.characters (owner_id);
CREATE INDEX characters_campaign_id_idx ON public.characters (campaign_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.characters TO authenticated;
GRANT ALL ON public.characters TO service_role;
ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner and party read characters" ON public.characters FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR (campaign_id IS NOT NULL AND public.is_campaign_member(campaign_id, auth.uid())));
CREATE POLICY "Owner creates characters" ON public.characters FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND campaign_id IS NULL);
CREATE POLICY "Owner or DM updates characters" ON public.characters FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR (campaign_id IS NOT NULL AND public.is_campaign_dm(campaign_id, auth.uid())))
  WITH CHECK (owner_id = auth.uid() OR (campaign_id IS NOT NULL AND public.is_campaign_dm(campaign_id, auth.uid())));
CREATE POLICY "Owner deletes characters" ON public.characters FOR DELETE TO authenticated USING (owner_id = auth.uid());

CREATE OR REPLACE FUNCTION public.point_buy_cost(_score integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE _score WHEN 8 THEN 0 WHEN 9 THEN 1 WHEN 10 THEN 2 WHEN 11 THEN 3 WHEN 12 THEN 4
                     WHEN 13 THEN 5 WHEN 14 THEN 7 WHEN 15 THEN 9 ELSE 1000 END
$$;

CREATE OR REPLACE FUNCTION public.guard_character_insert()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF public.point_buy_cost(NEW.strength) + public.point_buy_cost(NEW.dexterity) + public.point_buy_cost(NEW.constitution)
   + public.point_buy_cost(NEW.intelligence) + public.point_buy_cost(NEW.wisdom) + public.point_buy_cost(NEW.charisma) > 27 THEN
    RAISE EXCEPTION 'Starting attributes must be between 8 and 15 and cost at most 27 points';
  END IF;
  NEW.hp := 20; NEW.max_hp := 20; NEW.ki := 10; NEW.max_ki := 10;
  NEW.realm := 1; NEW.stage := 1; NEW.fighting_mastery := 0; NEW.shadow_mastery := 0;
  NEW.gold := 0; NEW.silver := 0; NEW.copper := 0; NEW.spirit_stones := 0;
  NEW.shadows := '[]'::jsonb; NEW.inventory := '[]'::jsonb;
  RETURN NEW;
END $$;
CREATE TRIGGER characters_guard_insert BEFORE INSERT ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.guard_character_insert();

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
      NEW.gold, NEW.silver, NEW.copper, NEW.spirit_stones, NEW.martial_path)
     IS DISTINCT FROM
     (OLD.strength, OLD.dexterity, OLD.constitution, OLD.intelligence, OLD.wisdom, OLD.charisma,
      OLD.max_hp, OLD.max_ki, OLD.realm, OLD.stage, OLD.fighting_mastery, OLD.shadow_mastery,
      OLD.gold, OLD.silver, OLD.copper, OLD.spirit_stones, OLD.martial_path) THEN
    RAISE EXCEPTION 'Only the Dungeon Master can change these statistics while the character is in a campaign';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER characters_guard_update BEFORE UPDATE ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.guard_character_update();

-- ===== join / leave =====
CREATE OR REPLACE FUNCTION public.join_campaign(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE cid uuid; uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  SELECT id INTO cid FROM public.campaigns WHERE invite_code = upper(trim(_code));
  IF cid IS NULL THEN RAISE EXCEPTION 'No campaign uses that invite code'; END IF;
  IF NOT public.is_campaign_dm(cid, uid) THEN
    INSERT INTO public.campaign_members (campaign_id, user_id) VALUES (cid, uid) ON CONFLICT DO NOTHING;
  END IF;
  RETURN cid;
END $$;
CREATE OR REPLACE FUNCTION public.remove_campaign_member(_campaign_id uuid, _user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT (uid = _user_id OR public.is_campaign_dm(_campaign_id, uid)) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  PERFORM set_config('app.bypass_character_guard', 'on', true);
  UPDATE public.characters SET campaign_id = NULL WHERE campaign_id = _campaign_id AND owner_id = _user_id;
  PERFORM set_config('app.bypass_character_guard', 'off', true);
  DELETE FROM public.combatants WHERE campaign_id = _campaign_id
    AND character_id IN (SELECT id FROM public.characters WHERE owner_id = _user_id);
  DELETE FROM public.campaign_members WHERE campaign_id = _campaign_id AND user_id = _user_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.join_campaign(text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.remove_campaign_member(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_campaign(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_campaign_member(uuid, uuid) TO authenticated;

-- ===== missions =====
CREATE TABLE public.missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  rank text NOT NULL DEFAULT 'C',
  reward text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX missions_campaign_id_idx ON public.missions (campaign_id);

-- ===== atlas =====
CREATE TABLE public.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  name text NOT NULL,
  region text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'City',
  danger integer NOT NULL DEFAULT 1 CHECK (danger BETWEEN 1 AND 5),
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX locations_campaign_id_idx ON public.locations (campaign_id);

-- ===== combat =====
CREATE TABLE public.combatants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  character_id uuid REFERENCES public.characters(id) ON DELETE CASCADE,
  name text NOT NULL,
  initiative integer NOT NULL DEFAULT 0,
  hp integer NOT NULL DEFAULT 10 CHECK (hp >= 0),
  max_hp integer NOT NULL DEFAULT 10 CHECK (max_hp >= 1),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX combatants_campaign_id_idx ON public.combatants (campaign_id);
CREATE INDEX combatants_character_id_idx ON public.combatants (character_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['missions', 'locations', 'combatants'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "Members read" ON public.%I FOR SELECT TO authenticated USING (public.is_campaign_member(campaign_id, auth.uid()))', t);
    EXECUTE format('CREATE POLICY "DM inserts" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_campaign_dm(campaign_id, auth.uid()))', t);
    EXECUTE format('CREATE POLICY "DM updates" ON public.%I FOR UPDATE TO authenticated USING (public.is_campaign_dm(campaign_id, auth.uid())) WITH CHECK (public.is_campaign_dm(campaign_id, auth.uid()))', t);
    EXECUTE format('CREATE POLICY "DM deletes" ON public.%I FOR DELETE TO authenticated USING (public.is_campaign_dm(campaign_id, auth.uid()))', t);
  END LOOP;
END $$;

-- ===== dice rolls =====
CREATE TABLE public.dice_rolls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE CASCADE,
  roller text NOT NULL DEFAULT '',
  label text NOT NULL DEFAULT '',
  expression text NOT NULL,
  total integer NOT NULL,
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dice_rolls_campaign_id_idx ON public.dice_rolls (campaign_id, created_at DESC);
CREATE INDEX dice_rolls_user_id_idx ON public.dice_rolls (user_id, created_at DESC);
GRANT SELECT, INSERT ON public.dice_rolls TO authenticated;
GRANT ALL ON public.dice_rolls TO service_role;
ALTER TABLE public.dice_rolls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own or campaign rolls" ON public.dice_rolls FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (campaign_id IS NOT NULL AND public.is_campaign_member(campaign_id, auth.uid())));
CREATE POLICY "Insert own rolls" ON public.dice_rolls FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND (campaign_id IS NULL OR public.is_campaign_member(campaign_id, auth.uid())));

-- ===== realtime =====
ALTER PUBLICATION supabase_realtime ADD TABLE public.characters, public.campaigns, public.campaign_members,
  public.missions, public.locations, public.combatants, public.dice_rolls;