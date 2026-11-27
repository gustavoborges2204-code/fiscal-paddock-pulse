CREATE TABLE public.youtube_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  search_query text NOT NULL,
  channel_id text,
  modality text NOT NULL DEFAULT 'virtual',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.youtube_sources TO service_role;
ALTER TABLE public.youtube_sources ENABLE ROW LEVEL SECURITY;
INSERT INTO public.youtube_sources (name, search_query, modality) VALUES
 ('Grande Prêmio', 'Grande Prêmio automobilismo', 'real'),
 ('Elleven TV', 'elleven TV automobilismo virtual', 'virtual'),
 ('CRAV TV', 'CRAV TV automobilismo virtual', 'virtual'),
 ('F1BC Esports', 'F1BC Esports', 'virtual');
ALTER TABLE public.race_events ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';
ALTER TABLE public.race_events ADD COLUMN IF NOT EXISTS external_id text;
CREATE UNIQUE INDEX IF NOT EXISTS race_events_external_id_key ON public.race_events (external_id);