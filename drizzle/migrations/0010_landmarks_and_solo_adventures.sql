ALTER TABLE public.campaign_maps ADD COLUMN landmarks jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.saved_maps ADD COLUMN landmarks jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE public.solo_adventures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  character_id uuid NOT NULL UNIQUE REFERENCES public.characters(id) ON DELETE CASCADE,
  messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  turn_day date NOT NULL DEFAULT CURRENT_DATE,
  turn_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX solo_adventures_owner_day ON public.solo_adventures (owner_id, turn_day);

GRANT SELECT, DELETE ON public.solo_adventures TO authenticated;
GRANT ALL ON public.solo_adventures TO service_role;

ALTER TABLE public.solo_adventures ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Players read their own solo adventures" ON public.solo_adventures
  FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "Players delete their own solo adventures" ON public.solo_adventures
  FOR DELETE TO authenticated USING (owner_id = auth.uid());