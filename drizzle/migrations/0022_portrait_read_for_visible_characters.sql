CREATE INDEX characters_portrait_path_idx ON public.characters (portrait_path) WHERE portrait_path <> '';
CREATE POLICY "Portraits of characters you can see" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'portraits' AND EXISTS (SELECT 1 FROM public.characters ch WHERE ch.portrait_path = storage.objects.name));