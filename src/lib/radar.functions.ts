import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CATEGORIES, isWantedRace, NATIONAL, STATES } from "./radar";
import { requireOwner } from "./owner-middleware";
import { newsSourceSchema } from "./news-source-schema";

export const getNews = createServerFn({ method: "GET" }).handler(async () => {
  const { loadNews } = await import("./radar.server");
  return loadNews(200);
});

export const getRaces = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - 3 * 3600_000).toISOString();
  const { data, error } = await supabaseAdmin.from("race_events").select("*").gte("starts_at", since).order("starts_at").limit(100);
  if (error) throw error;
  const { data: sources, error: sourceError } = await supabaseAdmin.from("youtube_sources").select("id, name, channel_id, active");
  if (sourceError) throw sourceError;
  return (data ?? []).flatMap((r) => {
    const source = r.source === "youtube" ? sources?.find((s) => s.id === r.youtube_source_id) : null;
    if (r.source === "youtube" && !source?.active) return [];
    if (!isWantedRace(r.series, r.title, { source: r.source, channelId: source?.channel_id ?? null })) return [];
    return [{ ...r, channel: source ? `YouTube · ${source.name}` : r.channel, series: source?.name ?? r.series }];
  });
});

export const getPrefs = createServerFn({ method: "GET" }).handler(async () => {
  const { loadPrefs } = await import("./radar.server");
  const { states, categories, send_time, daily_limit, emails, active } = await loadPrefs();
  // Public pages never receive the recipient addresses.
  void emails;
  return { states, categories, send_time, daily_limit, emails: [] as string[], active };
});

export const getOwnerPrefs = createServerFn({ method: "GET" }).middleware([requireOwner]).handler(async () => {
  const { loadPrefs } = await import("./radar.server");
  const { states, categories, send_time, daily_limit, emails, active } = await loadPrefs();
  return { states, categories, send_time, daily_limit, emails, active };
});

const prefsSchema = z.object({
  states: z.array(z.enum([NATIONAL, ...STATES])).min(1).max(28),
  categories: z.array(z.enum(CATEGORIES.map((c) => c.id) as [string, ...string[]])).min(1),
  send_time: z.string().regex(/^([01]\d|2[0-3]):00$/),
  daily_limit: z.number().int().min(1).max(20),
  emails: z.array(z.string().trim().email().max(255)).max(10),
  active: z.boolean(),
});

export const savePrefs = createServerFn({ method: "POST" }).middleware([requireOwner])
  .inputValidator((d) => prefsSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("user_preferences").upsert({ id: 1, ...data, updated_at: new Date().toISOString() });
    if (error) throw error;
    return { ok: true };
  });

export const getSends = createServerFn({ method: "GET" }).middleware([requireOwner]).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("email_sends").select("*").order("created_at", { ascending: false }).limit(5);
  if (error) throw error;
  return data ?? [];
});

export const sendTestEmail = createServerFn({ method: "POST" }).middleware([requireOwner]).handler(async () => {
  const { runDigest } = await import("./radar.server");
  return runDigest("test");
});

export const refreshRaces = createServerFn({ method: "POST" }).handler(async () => {
  const { collectRaces } = await import("./paddock.server");
  return collectRaces();
});

export const refreshNews = createServerFn({ method: "POST" }).handler(async () => {
  const { collectNews } = await import("./news.server");
  const { startJobRun } = await import("./jobs.server");
  const finish = await startJobRun("collect");
  try {
    const [rss, ai] = await Promise.all([
      collectNews(new Date(), 22_000, true, "rss", 0, news => finish.progress({ manual: true, news })),
      collectNews(new Date(), 22_000, true, "gemini"),
    ]);
    const news = { ...rss, saved: rss.saved + ai.saved, gemini: ai.gemini, errors: [...rss.errors, ...ai.errors], failed: rss.failed + ai.failed, sources: [...rss.sources, ...ai.sources] };
    await finish(news.errors.length && !news.saved ? "erro" : "ok", { manual: true, news });
    return news;
  } catch (e) {
    await finish("erro", { manual: true, news: e instanceof Error ? e.message : String(e) });
    throw e;
  }
});

export const getSystemHealth = createServerFn({ method: "GET" }).middleware([requireOwner]).handler(async () => {
  const { loadSystemHealth } = await import("./health.server");
  return loadSystemHealth();
});

export const getDigestAlert = createServerFn({ method: "GET" }).handler(async () => {
  const { loadDigestAlert } = await import("./radar.server");
  return loadDigestAlert();
});

export const resendDigest = createServerFn({ method: "POST" }).middleware([requireOwner]).handler(async () => {
  const { runDigest } = await import("./radar.server");
  const r = await runDigest("reenvio");
  return { status: r.status, detail: r.detail, itemCount: r.itemCount, recipients: r.recipients };
});

export const getSources = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("youtube_sources").select("id, name, search_query, modality, active, channel_id").order("name");
  if (error) throw error;
  return data ?? [];
});

const sourceSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(80),
  search_query: z.string().trim().min(2).max(200),
  modality: z.enum(["real", "virtual"]),
  active: z.boolean(),
});

export const saveSource = createServerFn({ method: "POST" }).middleware([requireOwner])
  .inputValidator((d) => sourceSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { id, ...fields } = data;
    if (!id) {
      const { error } = await supabaseAdmin.from("youtube_sources").insert({ ...fields, channel_id: null });
      if (error) throw error;
      return { ok: true };
    }
    const { data: cur } = await supabaseAdmin.from("youtube_sources").select("search_query").eq("id", id).maybeSingle();
    // A new channel link must be resolved again on the next collection.
    const reset = cur && cur.search_query !== fields.search_query ? { channel_id: null } : {};
    const { error } = await supabaseAdmin.from("youtube_sources").update({ ...fields, ...reset }).eq("id", id);
    if (error) throw error;
    return { ok: true };
  });

export const getNewsSources = createServerFn({ method: "GET" }).middleware([requireOwner]).handler(async () => {
  const { loadNewsSources } = await import("./news-sources.server");
  return loadNewsSources();
});
export const saveNewsSource = createServerFn({ method: "POST" }).middleware([requireOwner])
  .inputValidator(input => newsSourceSchema.parse(input)).handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { id, ...fields } = data;
    const { error } = id ? await supabaseAdmin.from("news_sources").update(fields).eq("id", id) : await supabaseAdmin.from("news_sources").insert(fields);
    if (error) throw error;
    return { ok: true };
  });
