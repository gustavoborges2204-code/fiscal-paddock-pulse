ALTER TABLE public.race_events ADD COLUMN youtube_source_id uuid REFERENCES public.youtube_sources(id);
CREATE INDEX race_events_youtube_source_idx ON public.race_events(youtube_source_id);
UPDATE public.race_events r SET youtube_source_id=s.id FROM public.youtube_sources s WHERE r.source='youtube' AND r.channel='YouTube · ' || s.name;