ALTER TABLE public.campaign_maps DROP CONSTRAINT campaign_maps_cols_check;
ALTER TABLE public.campaign_maps ADD CONSTRAINT campaign_maps_cols_check CHECK (cols >= 4 AND cols <= 2400);
ALTER TABLE public.campaign_maps DROP CONSTRAINT campaign_maps_rows_check;
ALTER TABLE public.campaign_maps ADD CONSTRAINT campaign_maps_rows_check CHECK (rows >= 4 AND rows <= 2400);

ALTER TABLE public.saved_maps DROP CONSTRAINT saved_maps_cols_check;
ALTER TABLE public.saved_maps ADD CONSTRAINT saved_maps_cols_check CHECK (cols >= 4 AND cols <= 2400);
ALTER TABLE public.saved_maps DROP CONSTRAINT saved_maps_rows_check;
ALTER TABLE public.saved_maps ADD CONSTRAINT saved_maps_rows_check CHECK (rows >= 4 AND rows <= 2400);

ALTER TABLE public.map_tokens DROP CONSTRAINT map_tokens_x_check;
ALTER TABLE public.map_tokens ADD CONSTRAINT map_tokens_x_check CHECK (x >= 0 AND x <= 2399);
ALTER TABLE public.map_tokens DROP CONSTRAINT map_tokens_y_check;
ALTER TABLE public.map_tokens ADD CONSTRAINT map_tokens_y_check CHECK (y >= 0 AND y <= 2399);

ALTER TABLE public.map_secrets DROP CONSTRAINT map_secrets_x_check;
ALTER TABLE public.map_secrets ADD CONSTRAINT map_secrets_x_check CHECK (x >= 0 AND x <= 2399);
ALTER TABLE public.map_secrets DROP CONSTRAINT map_secrets_y_check;
ALTER TABLE public.map_secrets ADD CONSTRAINT map_secrets_y_check CHECK (y >= 0 AND y <= 2399);