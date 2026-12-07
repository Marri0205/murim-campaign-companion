-- Hidden Dungeon Master rolls
ALTER TABLE public.campaigns ADD COLUMN dm_rolls_visible boolean NOT NULL DEFAULT false;
ALTER TABLE public.dice_rolls ADD COLUMN hidden boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.hide_dm_roll()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE camp public.campaigns;
BEGIN
  NEW.hidden := false;
  IF NEW.campaign_id IS NOT NULL THEN
    SELECT * INTO camp FROM public.campaigns WHERE id = NEW.campaign_id;
    IF FOUND AND camp.dm_id = NEW.user_id AND NOT camp.dm_rolls_visible THEN
      NEW.hidden := true;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER dice_rolls_hide_dm BEFORE INSERT ON public.dice_rolls FOR EACH ROW EXECUTE FUNCTION public.hide_dm_roll();

CREATE POLICY "Hidden rolls are for the roller and the Dungeon Master" ON public.dice_rolls AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT hidden OR user_id = auth.uid() OR (campaign_id IS NOT NULL AND public.is_campaign_dm(campaign_id, auth.uid())));
GRANT UPDATE (hidden) ON public.dice_rolls TO authenticated;
CREATE POLICY "Dungeon Master shows or hides own rolls" ON public.dice_rolls FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND campaign_id IS NOT NULL AND public.is_campaign_dm(campaign_id, auth.uid()))
  WITH CHECK (user_id = auth.uid() AND campaign_id IS NOT NULL AND public.is_campaign_dm(campaign_id, auth.uid()));

-- Record of NPC deaths and knockouts
CREATE TABLE public.npc_fates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  npc_id uuid REFERENCES public.npcs(id) ON DELETE SET NULL,
  npc_name text NOT NULL CHECK (char_length(npc_name) BETWEEN 1 AND 120),
  outcome text NOT NULL CHECK (outcome IN ('killed', 'knocked_out')),
  by_name text NOT NULL DEFAULT '' CHECK (char_length(by_name) <= 120),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  round integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX npc_fates_campaign_idx ON public.npc_fates (campaign_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.npc_fates TO authenticated;
GRANT ALL ON public.npc_fates TO service_role;
ALTER TABLE public.npc_fates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Campaign reads NPC fates" ON public.npc_fates FOR SELECT TO authenticated
  USING (public.is_campaign_dm(campaign_id, auth.uid()) OR public.is_campaign_member(campaign_id, auth.uid()));
CREATE POLICY "DM records NPC fates" ON public.npc_fates FOR INSERT TO authenticated
  WITH CHECK (public.is_campaign_dm(campaign_id, auth.uid()));
CREATE POLICY "DM edits NPC fates" ON public.npc_fates FOR UPDATE TO authenticated
  USING (public.is_campaign_dm(campaign_id, auth.uid())) WITH CHECK (public.is_campaign_dm(campaign_id, auth.uid()));
CREATE POLICY "DM removes NPC fates" ON public.npc_fates FOR DELETE TO authenticated
  USING (public.is_campaign_dm(campaign_id, auth.uid()));
ALTER PUBLICATION supabase_realtime ADD TABLE public.npc_fates;

-- A character cannot carry what it gained in one campaign into another
ALTER TABLE public.characters ADD COLUMN base jsonb;
ALTER TABLE public.characters ADD COLUMN grown_in uuid;
ALTER TABLE public.characters ADD COLUMN left_as jsonb;
COMMENT ON COLUMN public.characters.base IS 'How the character was before its first campaign; restored when it enters a different campaign.';
COMMENT ON COLUMN public.characters.grown_in IS 'The campaign whose growth the character currently carries.';
COMMENT ON COLUMN public.characters.left_as IS 'How the character was when it left grown_in; restored when it returns there.';

CREATE OR REPLACE FUNCTION public.character_progress(_c public.characters)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT jsonb_build_object(
    'strength', _c.strength, 'dexterity', _c.dexterity, 'constitution', _c.constitution,
    'intelligence', _c.intelligence, 'wisdom', _c.wisdom, 'charisma', _c.charisma,
    'hp', _c.hp, 'max_hp', _c.max_hp, 'ki', _c.ki, 'max_ki', _c.max_ki,
    'realm', _c.realm, 'stage', _c.stage, 'fighting_mastery', _c.fighting_mastery,
    'gold', _c.gold, 'silver', _c.silver, 'copper', _c.copper, 'spirit_stones', _c.spirit_stones,
    'techniques', _c.techniques, 'inventory', _c.inventory, 'custom_stats', _c.custom_stats,
    'power', _c.power, 'traits', _c.traits, 'alt_mode', _c.alt_mode, 'proficiencies', _c.proficiencies,
    'classes', _c.classes, 'alignment', _c.alignment, 'martial_path', _c.martial_path,
    'growth', _c.growth, 'prestige', _c.prestige, 'level', _c.level, 'next_cost', _c.next_cost
  )
$$;
REVOKE EXECUTE ON FUNCTION public.character_progress(public.characters) FROM public, anon;

CREATE OR REPLACE FUNCTION public.keep_growth_in_its_campaign()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.campaign_id IS NOT DISTINCT FROM OLD.campaign_id THEN
    RETURN NEW;
  END IF;
  IF NEW.campaign_id IS NULL THEN
    -- Leaving: remember how it left, so nothing changed outside comes back in.
    IF OLD.grown_in IS NOT DISTINCT FROM OLD.campaign_id THEN
      NEW.left_as := public.character_progress(OLD);
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.base IS NULL THEN
    NEW.base := public.character_progress(OLD);
    NEW.grown_in := NEW.campaign_id;
    NEW.left_as := NULL;
  ELSIF OLD.grown_in IS NOT DISTINCT FROM NEW.campaign_id THEN
    IF OLD.left_as IS NOT NULL THEN
      NEW := jsonb_populate_record(NEW, OLD.left_as);
    END IF;
    NEW.left_as := NULL;
  ELSE
    NEW := jsonb_populate_record(NEW, OLD.base);
    NEW.grown_in := NEW.campaign_id;
    NEW.left_as := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER characters_z_keep_growth BEFORE UPDATE OF campaign_id ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.keep_growth_in_its_campaign();

-- Characters already inside a campaign carry that campaign's growth.
UPDATE public.characters SET grown_in = campaign_id WHERE campaign_id IS NOT NULL;