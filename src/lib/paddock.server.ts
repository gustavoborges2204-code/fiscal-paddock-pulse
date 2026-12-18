import { XMLParser } from "fast-xml-parser";
import { chunks, GEMINI_NEWS_MODEL, googleFailure } from "./collection-rules";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { brtParts, inCollectWindow, isWantedRace } from "./radar";

type Row = { series: string; title: string; modality: string; starts_at: string; duration_minutes: number; channel: string; stream_url: string | null; source: string; external_id: string; youtube_source_id?: string };
const YT = "https://www.googleapis.com/youtube/v3";

async function yt(path: string, params: Record<string, string>) {
  const key = process.env["YOUTUBE_API_KEY"];
  if (!key) throw new Error("YOUTUBE_API_KEY não configurada");
  const r = await fetch(`${YT}/${path}?${new URLSearchParams({ ...params, key })}`, { signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`YouTube ${path} [${r.status}]: ${await r.text()}`);
  return r.json() as Promise<{ items?: any[] }>;
}

/** Upcoming lives scheduled on the followed YouTube channels. */
export async function collectYoutube(now = new Date(), onProgress?: (summary: { saved: number; read: number; failed: number; errors: string[] }) => Promise<void>) {
  const { data: sources, error } = await supabaseAdmin.from("youtube_sources").select("*").eq("active", true).order("name").limit(100);
  if (error) throw error;
  const rows: Row[] = [], errors: string[] = [];
  let read = 0;
  const idsBySource = await Promise.all((sources ?? []).map(async s => {
    try {
      let channelId = s.channel_id;
      if (!channelId) {
        const handle = s.search_query.trim().match(/@[\w.-]+/)?.[0];
        const explicit = s.search_query.match(/UC[\w-]{22}/)?.[0];
        channelId = explicit ?? (handle ? (await yt("channels", { part: "id", forHandle: handle })).items?.[0]?.id : null);
        if (!channelId) throw new Error("Informe o @ ou link oficial do canal");
        const { error } = await supabaseAdmin.from("youtube_sources").update({ channel_id: channelId }).eq("id", s.id);
        if (error) throw error;
      }
      const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`, { signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error(`RSS YouTube [${response.status}]: ${await response.text()}`);
      const parsed = new XMLParser({ ignoreAttributes: false }).parse(await response.text());
      const entries = parsed.feed?.entry ?? [];
      const list = Array.isArray(entries) ? entries : [entries];
      const ids = list.map(e => String(e["yt:videoId"] ?? "")).filter(id => /^[\w-]{11}$/.test(id));
      return { source: s, channelId: String(channelId), ids };
    } catch (e) { errors.push(`${s.name}: ${e instanceof Error ? e.message : String(e)}`); return null; }
  }));
  const valid = idsBySource.filter(s => s !== null);
  const failedSources = new Set<string>();
  // videos.list is one point per call; never search.list. Save each source in each completed batch.
  await Promise.all(chunks([...new Set(valid.flatMap(s => s.ids))], 50).map(async batch => {
    try {
      const videos = (await yt("videos", { part: "snippet,liveStreamingDetails", id: batch.join(",") })).items ?? [];
      for (const s of valid.filter(s => s.ids.some(id => batch.includes(id)))) {
        const sourceRows: Row[] = [];
        for (const v of videos.filter(v => s.ids.includes(v.id))) {
          const start = v.liveStreamingDetails?.scheduledStartTime;
          if (!start || !inCollectWindow(start, now) || !isWantedRace(s.source.name, String(v.snippet?.title ?? ""), { source: "youtube", channelId: s.channelId })) continue;
          sourceRows.push({ series: s.source.name, title: String(v.snippet.title).slice(0, 200), modality: s.source.modality, starts_at: new Date(start).toISOString(), duration_minutes: 120, channel: `YouTube · ${s.source.name}`, stream_url: `https://www.youtube.com/watch?v=${v.id}`, source: "youtube", youtube_source_id: s.source.id, external_id: `yt:${v.id}` });
        }
        if (sourceRows.length) {
          const { error } = await supabaseAdmin.from("race_events").upsert(sourceRows, { onConflict: "external_id" });
          if (error) { failedSources.add(s.source.id); errors.push(`${s.source.name}: ${error.message}`); continue; }
        }
        rows.push(...sourceRows);
        await onProgress?.({ saved: rows.length, read, failed: errors.length, errors: [...errors] });
      }
    } catch (e) {
      for (const s of valid.filter(s => s.ids.some(id => batch.includes(id)))) {
        failedSources.add(s.source.id);
        errors.push(`${s.source.name} · videos.list: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }));
  read = valid.filter(s => !failedSources.has(s.source.id)).length;
  return { rows, errors, read, failed: (sources ?? []).length - read };

}

/** Drops menu/link-only lines so the article body fits in the prompt. */
const cleanMd = (md: string) => md.slice(Math.max(0, md.search(/^# /m))).split("\n").filter((l) => !/^\s*(-\s*)?\[[^\]]*\]\([^)]*\)/.test(l) && l.trim()).join("\n");

const FC = "https://connector-gateway.lovable.dev/firecrawl/v2";

/** Reads the latest "programação / horários / transmissão" posts on Tomada de Tempo and extracts broadcasts with AI. */
export async function collectTomadaDeTempo(now = new Date()): Promise<{ rows: Row[]; errors: string[] }> {
  const lk = process.env["LOVABLE_API_KEY"], fk = process.env["FIRECRAWL_API_KEY"];
  if (!lk || !fk) return { rows: [], errors: ["Tomada de Tempo: conexão Firecrawl ausente"] };
  const { jobPause } = await import("./jobs.server");
  const pause = await jobPause("tomada-de-tempo");
  if (pause) return { rows: [], errors: [`Tomada de Tempo pausado: ${pause}`] };
  const r = await fetch(`${FC}/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": fk },
    body: JSON.stringify({ query: "site:tomadadetempo.com.br programação horários onde assistir transmissão", limit: 5, tbs: "qdr:w", lang: "pt", country: "br", scrapeOptions: { formats: ["markdown"], onlyMainContent: true } }),
    signal: AbortSignal.timeout(7000),
  }).catch(() => new Response("tempo esgotado", { status: 504 }));
  if (r.status === 402) {
    // No Firecrawl credits: pause this source for a day instead of failing every run.
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    await db.from("job_leases").upsert({ job: "tomada-de-tempo", pause_reason: "Firecrawl sem créditos", paused_until: new Date(Date.now() + 24 * 3600_000).toISOString() });
    return { rows: [], errors: ["Tomada de Tempo pausado por 24 h: conexão Firecrawl sem créditos"] };
  }
  if (!r.ok) return { rows: [], errors: [`Tomada de Tempo [${r.status}]: ${(await r.text()).slice(0, 160)}`] };
  const j = (await r.json()) as { data?: { web?: { url: string; title?: string; markdown?: string }[] } };
  const pages = (j.data?.web ?? []).filter((p) => p.markdown && /programacao|onde-assistir|transmiss/.test(p.url));
  if (!pages.length) return { rows: [], errors: [] };
  const text = pages.map((p) => `### ${p.title ?? ""} (${p.url})\n${cleanMd(p.markdown ?? "").slice(0, 5000)}`).join("\n\n");
  const prompt = `Hoje é ${now.toISOString()}. Extraia das páginas abaixo as transmissões de automobilismo com data e hora (horário de Brasília) e canal brasileiro (TV, streaming ou YouTube). Responda APENAS JSON: {"events":[{"series":"Stock Car","title":"Stock Car — Corrida em Interlagos","starts_at":"2026-11-29T14:00:00-03:00","duration_minutes":120,"channel":"Band / SporTV","modality":"real"|"virtual","url":"link da página"}]}. Não invente: ignore itens sem data e hora claras.\n\n${text}`;
  try {
    const key = process.env["GEMINI_API_KEY"];
    if (!key) throw new Error("Gemini não configurado");
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_NEWS_MODEL}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }), signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error(googleFailure(response.status, await response.text(), key).message);
    const res = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const raw = (res.candidates?.[0]?.content?.parts ?? []).map(p => p.text ?? "").join("");
    const m = raw.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(m ? m[0] : "{}") as { events?: any[] };
    const rows: Row[] = [];
    for (const e of parsed.events ?? []) {
      const d = new Date(e.starts_at);
      if (isNaN(d.getTime()) || !e.title || !inCollectWindow(d.toISOString(), now)) continue;
      const title = String(e.title).slice(0, 200);
      rows.push({
        series: String(e.series ?? "Automobilismo").slice(0, 80), title, modality: e.modality === "virtual" ? "virtual" : "real",
        starts_at: d.toISOString(), duration_minutes: Number(e.duration_minutes) > 0 ? Math.min(Number(e.duration_minutes), 600) : 120,
        channel: String(e.channel ?? "A confirmar").slice(0, 80), stream_url: typeof e.url === "string" ? e.url : null,
        source: "tomadadetempo", external_id: `tt:${d.toISOString()}:${title.toLowerCase().replace(/\W+/g, "-").slice(0, 60)}`,
      });
    }
    return { rows, errors: [] };
  } catch (e) {
    console.error("tomada de tempo extract failed", e);
    return { rows: [], errors: [`Tomada de Tempo: ${e instanceof Error ? e.message : String(e)}`] };
  }
}

/** Upcoming eligible broadcasts from active sources, shared by the public grid and e-mail. */
export async function loadRaces(now = new Date()) {
  const since = new Date(now.getTime() - 3 * 3600_000).toISOString();
  const { data, error } = await supabaseAdmin.from("race_events").select("*").gte("starts_at", since).order("starts_at").limit(100);
  if (error) throw error;
  const { data: sources, error: sourceError } = await supabaseAdmin.from("youtube_sources").select("id, name, channel_id, active");
  if (sourceError) throw sourceError;
  return (data ?? []).flatMap((race) => {
    const source = race.source === "youtube" ? sources?.find((s) => s.id === race.youtube_source_id) : null;
    if (race.source === "youtube" && !source?.active) return [];
    if (!isWantedRace(race.series, race.title, { source: race.source, channelId: source?.channel_id ?? null })) return [];
    return [{ ...race, channel: source ? `YouTube · ${source.name}` : race.channel, series: source?.name ?? race.series }];
  });
}

export async function collectRaces(now = new Date(), stage: "youtube" | "tomada" = "youtube") {
  const { acquireJobLease, startJobRun, sweepStaleRuns } = await import("./jobs.server");
  await sweepStaleRuns("collect");
  const job = `race-collect-${stage}`;
  const release = await acquireJobLease(job);
  const empty = { saved: 0, youtube: 0, tomadaDeTempo: 0, read: 0, failed: 0, errors: [] as string[], stage, alreadyToday: false };
  if (!release) return { ...empty, errors: ["Coleta já em andamento"] };
  try {
    const date = brtParts(now).date;
    const { data, error } = await supabaseAdmin.from("job_runs").select("id,started_at,detail").eq("job", job).gte("started_at", `${date}T00:00:00-03:00`).limit(1);
    if (error) throw error;
    if (data?.length) return { ...empty, alreadyToday: true };
    const finish = await startJobRun(job);
    const healthFinish = await startJobRun("collect");
    try {
      const result = stage === "youtube" ? await collectYoutube(now, summary => healthFinish.progress({ stage, races: { ...empty, ...summary } })) : await collectTomadaDeTempo(now);
      const rows = stage === "tomada" ? result.rows.filter(r => isWantedRace(r.series, r.title)) : result.rows;
      if (stage === "tomada" && rows.length) {
        const { error } = await supabaseAdmin.from("race_events").upsert(rows, { onConflict: "external_id" });
        if (error) throw error;
      }
      const paused = stage === "tomada" && result.errors.length > 0 && result.errors.every(error => /pausado|conexão Firecrawl ausente/i.test(error));
      const errors = paused ? [] : result.errors;
      const summary = { ...empty, saved: rows.length, youtube: stage === "youtube" ? rows.length : 0, tomadaDeTempo: stage === "tomada" ? rows.length : 0,
        read: "read" in result ? Number(result.read) : paused || !result.errors.length ? 1 : 0,
        failed: "failed" in result ? Number(result.failed) : errors.length ? 1 : 0, errors, pauses: paused ? result.errors : [] as string[] };
      await finish(errors.length ? "erro" : paused ? "pausado" : "ok", summary);
      await healthFinish(errors.length ? "erro" : paused ? "pausado" : "ok", { stage, races: summary });
      return summary;
    } catch (e) {
      const errors = [e instanceof Error ? e.message : String(e)];
      await finish("erro", { errors }); await healthFinish("erro", { stage, races: { ...empty, failed: 1, errors } });
      return { ...empty, failed: 1, errors };
    }
  } finally { await release(); }
}
