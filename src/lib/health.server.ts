import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { loadNewsSources } from "./news-sources.server";
import { sweepStaleRuns } from "./jobs.server";
import { googleNewsDomain } from "./official-news";

/** One read model for collection, delivery, source and failure monitoring. No recipient addresses are exposed. */
export async function loadSystemHealth() {
  await sweepStaleRuns("collect");
  const now = new Date().toISOString();
  const [runs, sends, pauses, latestNews] = await Promise.all([
    supabaseAdmin.from("job_runs").select("id, job, status, started_at, finished_at, detail").order("started_at", { ascending: false }).limit(100),
    supabaseAdmin.from("email_sends").select("id, kind, status, created_at, item_count, detail").order("created_at", { ascending: false }).limit(5),
    supabaseAdmin.from("job_leases").select("job, paused_until, pause_reason").gt("paused_until", now),
    supabaseAdmin.from("news_items").select("title, source, created_at, published_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (runs.error) throw runs.error;
  if (sends.error) throw sends.error;
  if (pauses.error) throw pauses.error;
  if (latestNews.error) throw latestNews.error;
  return {
    generatedAt: now,
    runs: runs.data ?? [],
    sends: sends.data ?? [],
    pauses: pauses.data ?? [],
    latestNews: latestNews.data,
    sources: (await loadNewsSources()).sort((a, b) => Number(a.state !== "BR") - Number(b.state !== "BR") || a.state.localeCompare(b.state) || Number(b.active) - Number(a.active)).map(s => ({ ...s, via: googleNewsDomain(s.url) ? "Google Notícias por domínio" : "site direto", kind: s.kind === "RSS" ? "RSS" : "Página", paused_until: s.paused_until && new Date(s.paused_until).getTime() > Date.now() ? s.paused_until : null })),
  };
}
