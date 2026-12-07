ALTER TABLE public.npcs ADD COLUMN sheet jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.combatants ADD COLUMN npc_id uuid REFERENCES public.npcs(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.end_turn(_campaign_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  camp public.campaigns;
  ids uuid[];
  pos int;
  uid uuid := auth.uid();
BEGIN
  SELECT * INTO camp FROM public.campaigns WHERE id = _campaign_id FOR UPDATE;
  IF NOT FOUND OR NOT camp.combat_active THEN
    RAISE EXCEPTION 'No battle is running';
  END IF;
  IF uid IS NULL OR camp.dm_id <> uid THEN
    IF camp.combat_turn IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.combatants cb
      JOIN public.characters ch ON ch.id = cb.character_id
      WHERE cb.id = camp.combat_turn AND cb.campaign_id = _campaign_id AND ch.owner_id = uid
    ) THEN
      RAISE EXCEPTION 'It is not your turn';
    END IF;
  END IF;
  ids := ARRAY(SELECT id FROM public.combatants WHERE campaign_id = _campaign_id ORDER BY initiative DESC, created_at, id);
  IF coalesce(array_length(ids, 1), 0) = 0 THEN
    RETURN;
  END IF;
  pos := array_position(ids, camp.combat_turn);
  IF pos IS NULL THEN
    UPDATE public.campaigns SET combat_turn = ids[1] WHERE id = _campaign_id;
  ELSIF pos >= array_length(ids, 1) THEN
    UPDATE public.campaigns SET combat_turn = ids[1], combat_round = combat_round + 1 WHERE id = _campaign_id;
  ELSE
    UPDATE public.campaigns SET combat_turn = ids[pos + 1] WHERE id = _campaign_id;
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.end_turn(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.end_turn(uuid) TO authenticated, service_role;