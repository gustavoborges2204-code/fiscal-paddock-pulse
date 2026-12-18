ALTER TABLE public.news_sources
  ADD COLUMN consecutive_pauses integer NOT NULL DEFAULT 0,
  ADD COLUMN needs_review boolean NOT NULL DEFAULT false,
  ADD COLUMN last_saved_at timestamptz;

UPDATE public.news_sources AS source
SET last_saved_at = latest.last_saved_at
FROM (
  SELECT source, max(created_at) AS last_saved_at
  FROM public.news_items
  GROUP BY source
) AS latest
WHERE latest.source = source.name;