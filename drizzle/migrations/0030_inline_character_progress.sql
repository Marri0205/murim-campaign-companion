CREATE OR REPLACE FUNCTION public.progress_of(_row jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb) FROM jsonb_each(_row)
  WHERE key = ANY (ARRAY['strength','dexterity','constitution','intelligence','wisdom','charisma','hp','max_hp','ki','max_ki',
    'realm','stage','fighting_mastery','gold','silver','copper','spirit_stones','techniques','inventory','custom_stats','power',
    'traits','alt_mode','proficiencies','classes','alignment','martial_path','growth','prestige','level','next_cost'])
$$;
REVOKE EXECUTE ON FUNCTION public.progress_of(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.progress_of(jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.keep_growth_in_its_campaign()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.base := NULL;
    NEW.grown_in := NULL;
    NEW.left_as := NULL;
    RETURN NEW;
  END IF;
  NEW.base := OLD.base;
  NEW.grown_in := OLD.grown_in;
  NEW.left_as := OLD.left_as;
  IF NEW.campaign_id IS NOT DISTINCT FROM OLD.campaign_id THEN
    RETURN NEW;
  END IF;
  IF NEW.campaign_id IS NULL THEN
    IF OLD.grown_in IS NOT DISTINCT FROM OLD.campaign_id THEN
      NEW.left_as := public.progress_of(to_jsonb(OLD));
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.base IS NULL THEN
    NEW.base := public.progress_of(to_jsonb(OLD));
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

DROP FUNCTION public.character_progress(public.characters);