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
  IF NEW.campaign_id IS NULL THEN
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
DROP TRIGGER characters_z_keep_growth ON public.characters;
CREATE TRIGGER characters_z_keep_growth BEFORE INSERT OR UPDATE ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.keep_growth_in_its_campaign();