ALTER TABLE public.news_sources
  ADD COLUMN paused_until TIMESTAMPTZ,
  ADD COLUMN pause_reason TEXT;

COMMENT ON COLUMN public.news_sources.paused_until IS 'Pausa automática temporária após recusa de acesso; a fonte volta a ser lida após este horário.';
COMMENT ON COLUMN public.news_sources.pause_reason IS 'Motivo curto da pausa automática da fonte.';