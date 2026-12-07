CREATE OR REPLACE FUNCTION public.keep_growth_in_its_campaign()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.base := NULL;
    NEW.grown_in := NULL;
    NEW.left_as := NULL;
    RETURN NEW;
  END IF;
  -- Nobody writes these by hand: only the moves below change them.
  NEW.base := OLD.base;
  NEW.grown_in := OLD.grown_in;
  NEW.left_as := OLD.left_as;
  IF NEW.campaign_id IS NOT DISTINCT FROM OLD.campaign_id THEN
    RETURN NEW;
  END IF;
  -- Leaving a campaign: remember what the character had there.
  IF OLD.campaign_id IS NOT NULL THEN
    NEW.left_as := coalesce(OLD.left_as, '{}'::jsonb) || jsonb_build_object(OLD.campaign_id::text, public.progress_of(to_jsonb(OLD)));
  END IF;
  IF NEW.campaign_id IS NULL THEN
    RETURN NEW;
  END IF;
  -- Entering one: its own growth there if it has been before, otherwise how it was before its first campaign.
  IF NEW.left_as ? NEW.campaign_id::text THEN
    NEW := jsonb_populate_record(NEW, NEW.left_as -> NEW.campaign_id::text);
  ELSIF OLD.base IS NULL THEN
    NEW.base := public.progress_of(to_jsonb(OLD));
  ELSE
    NEW := jsonb_populate_record(NEW, OLD.base);
  END IF;
  RETURN NEW;
END $$;
UPDATE public.characters SET left_as = NULL WHERE left_as IS NOT NULL;
COMMENT ON COLUMN public.characters.left_as IS 'What the character had in each campaign it has left, by campaign id; restored when it returns there.';
COMMENT ON COLUMN public.characters.grown_in IS 'DEPRECATED: replaced by the per-campaign records in left_as.';