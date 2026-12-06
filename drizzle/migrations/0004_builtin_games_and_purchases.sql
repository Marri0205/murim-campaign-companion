ALTER TABLE public.game_systems ADD COLUMN is_builtin boolean NOT NULL DEFAULT false;
ALTER TABLE public.game_systems ADD COLUMN theme text NOT NULL DEFAULT 'custom';

CREATE TABLE public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  price_id text NOT NULL,
  paddle_transaction_id text NOT NULL UNIQUE,
  environment text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX purchases_user_idx ON public.purchases (user_id, price_id);
GRANT SELECT ON public.purchases TO authenticated;
GRANT ALL ON public.purchases TO service_role;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own purchases" ON public.purchases FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.has_rule_set_unlock(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.purchases WHERE user_id = _user_id AND price_id = 'rule_set_unlock_once')
$$;
REVOKE EXECUTE ON FUNCTION public.has_rule_set_unlock(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_rule_set_unlock(uuid) TO authenticated, service_role;

DROP POLICY "Creators add rule sets" ON public.game_systems;
CREATE POLICY "Creators add rule sets" ON public.game_systems FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid()) AND NOT is_builtin
    AND (public.has_role((SELECT auth.uid()), 'admin') OR public.has_rule_set_unlock((SELECT auth.uid())))
  );
DROP POLICY "Owner updates rule set" ON public.game_systems;
CREATE POLICY "Owner updates rule set" ON public.game_systems FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()) AND NOT is_builtin) WITH CHECK (owner_id = (SELECT auth.uid()) AND NOT is_builtin);
DROP POLICY "Owner deletes rule set" ON public.game_systems;
CREATE POLICY "Owner deletes rule set" ON public.game_systems FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()) AND NOT is_builtin);
CREATE POLICY "Everyone reads built-in games" ON public.game_systems FOR SELECT TO authenticated USING (is_builtin);

INSERT INTO public.game_systems (owner_id, name, description, hp_label, energy_label, stats, tiers, is_builtin, theme)
SELECT p.id, g.name, g.description, g.hp_label, g.energy_label, g.stats::jsonb, g.tiers::jsonb, true, g.theme
FROM (SELECT id FROM public.profiles ORDER BY created_at LIMIT 1) p
CROSS JOIN (VALUES
  ('One Piece', 'Pirate crews, Devil Fruits, Haki and bounties on the Grand Line.', 'HP', 'Haki',
   '[{"key":"s0_strength","label":"Strength"},{"key":"s1_speed","label":"Speed"},{"key":"s2_endurance","label":"Endurance"},{"key":"s3_willpower","label":"Willpower"},{"key":"s4_devil_fruit","label":"Devil Fruit"},{"key":"s5_navigation","label":"Navigation"}]',
   '["Cabin Boy","Rookie","Supernova","Warlord","Commander","Admiral","Emperor","Pirate King"]', 'onepiece'),
  ('Dragon Ball', 'Martial artists, power levels, transformations and Ki blasts.', 'Health', 'Ki',
   '[{"key":"s0_power","label":"Power"},{"key":"s1_speed","label":"Speed"},{"key":"s2_ki_control","label":"Ki Control"},{"key":"s3_durability","label":"Durability"},{"key":"s4_technique","label":"Technique"},{"key":"s5_spirit","label":"Spirit"}]',
   '["Earthling","Fighter","Elite","Super Saiyan","Super Saiyan 2","Super Saiyan 3","Super Saiyan God","Super Saiyan Blue","Ultra Instinct"]', 'dragonball'),
  ('Transformers', 'Robots in disguise fighting for Energon with their own tech specs.', 'Armor', 'Energon',
   '[{"key":"s0_strength","label":"Strength"},{"key":"s1_intelligence","label":"Intelligence"},{"key":"s2_speed","label":"Speed"},{"key":"s3_endurance","label":"Endurance"},{"key":"s4_courage","label":"Courage"},{"key":"s5_firepower","label":"Firepower"},{"key":"s6_skill","label":"Skill"}]',
   '["Protoform","Scout","Warrior","Lieutenant","Commander","Prime"]', 'transformers'),
  ('D&D 5e', 'Classic fifth-edition fantasy with the six ability scores.', 'Hit Points', 'Spell Points',
   '[{"key":"s0_strength","label":"Strength"},{"key":"s1_dexterity","label":"Dexterity"},{"key":"s2_constitution","label":"Constitution"},{"key":"s3_intelligence","label":"Intelligence"},{"key":"s4_wisdom","label":"Wisdom"},{"key":"s5_charisma","label":"Charisma"}]',
   '["Local Hero","Hero of the Realm","Master of the Realm","Master of the World"]', 'dnd5e')
) AS g(name, description, hp_label, energy_label, stats, tiers, theme);