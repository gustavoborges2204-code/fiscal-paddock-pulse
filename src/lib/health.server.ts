import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { OFFICIAL_SOURCE_SUMMARY } from "./official-sources";

/** One read model for collection, delivery, source and failure monitoring. No recipient addresses are exposed. */
export async function loadSystemHealth() {
  const now = new Date().toISOString();
  const [runs, sends, pauses, latestNews] = await Promise.all([
    supabaseAdmin.from("job_runs").select("id, job, status, started_at, finished_at, detail").order("started_at", { ascending: false }).limit(30),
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
    sources: OFFICIAL_SOURCE_SUMMARY,
  };
}
