import { generateChatCompletion } from "@lovable.dev/ai-gateway";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { inCollectWindow, isWantedRace } from "./radar";

type Row = { series: string; title: string; modality: string; starts_at: string; duration_minutes: number; channel: string; stream_url: string | null; source: string; external_id: string; youtube_source_id?: string };
const YT = "https://www.googleapis.com/youtube/v3";

async function yt(path: string, params: Record<string, string>) {
  const key = process.env["YOUTUBE_API_KEY"];
  if (!key) throw new Error("YOUTUBE_API_KEY não configurada");
  const r = await fetch(`${YT}/${path}?${new URLSearchParams({ ...params, key })}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`YouTube ${path} [${r.status}]: ${await r.text()}`);
  return r.json() as Promise<{ items?: any[] }>;
}

/** Upcoming lives scheduled on the followed YouTube channels. */
export async function collectYoutube(now = new Date()): Promise<{ rows: Row[]; errors: string[] }> {
  const { data: sources, error } = await supabaseAdmin.from("youtube_sources").select("*").eq("active", true);
  if (error) throw error;
  const rows: Row[] = [];
  const errors: string[] = [];
  for (const s of sources ?? []) {
    try {
      let channelId = s.channel_id;
      if (!channelId) {
        const handle = s.search_query.trim().match(/@[\w.-]+/)?.[0];
        if (handle) channelId = (await yt("channels", { part: "id", forHandle: handle })).items?.[0]?.id ?? null;
        if (!channelId) {
          const found = await yt("search", { part: "snippet", type: "channel", q: s.search_query, maxResults: "1", regionCode: "BR" });
          channelId = found.items?.[0]?.snippet?.channelId ?? found.items?.[0]?.id?.channelId ?? null;
        }
        if (!channelId) { errors.push(`${s.name}: canal não encontrado`); continue; }
        await supabaseAdmin.from("youtube_sources").update({ channel_id: channelId }).eq("id", s.id);
      }
      const up = await yt("search", { part: "id", channelId, eventType: "upcoming", type: "video", maxResults: "25" });
      const ids = (up.items ?? []).map((i) => i.id?.videoId).filter(Boolean);
      if (!ids.length) continue;
      const vids = await yt("videos", { part: "snippet,liveStreamingDetails", id: ids.join(",") });
      for (const v of vids.items ?? []) {
        const start = v.liveStreamingDetails?.scheduledStartTime;
        if (!start || !inCollectWindow(start, now)) continue;
        if (!isWantedRace(s.name, String(v.snippet?.title ?? ""), { source: "youtube", channelId })) continue;
        rows.push({
          series: s.name, title: String(v.snippet?.title ?? "Transmissão").slice(0, 200), modality: s.modality,
          starts_at: new Date(start).toISOString(), duration_minutes: 120, channel: `YouTube · ${s.name}`,
          stream_url: `https://www.youtube.com/watch?v=${v.id}`, source: "youtube", youtube_source_id: s.id, external_id: `yt:${v.id}`,
        });
      }
    } catch (e) {
      console.error("youtube source failed", s.name, e);
      errors.push(`${s.name}: ${e instanceof Error ? e.message.slice(0, 160) : "erro"}`);
    }
  }
  return { rows, errors };
}

/** Drops menu/link-only lines so the article body fits in the prompt. */
const cleanMd = (md: string) => md.slice(Math.max(0, md.search(/^# /m))).split("\n").filter((l) => !/^\s*(-\s*)?\[[^\]]*\]\([^)]*\)/.test(l) && l.trim()).join("\n");

const FC = "https://connector-gateway.lovable.dev/firecrawl/v2";

/** Reads the latest "programação / horários / transmissão" posts on Tomada de Tempo and extracts broadcasts with AI. */
export async function collectTomadaDeTempo(now = new Date()): Promise<{ rows: Row[]; errors: string[] }> {
  const lk = process.env["LOVABLE_API_KEY"], fk = process.env["FIRECRAWL_API_KEY"];
  if (!lk || !fk) return { rows: [], errors: ["Tomada de Tempo: conexão Firecrawl ausente"] };
  const { jobPause } = await import("./jobs.server");
  if (await jobPause("tomada-de-tempo")) return { rows: [], errors: [] };
  const r = await fetch(`${FC}/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": fk },
    body: JSON.stringify({ query: "site:tomadadetempo.com.br programação horários onde assistir transmissão", limit: 5, tbs: "qdr:w", lang: "pt", country: "br", scrapeOptions: { formats: ["markdown"], onlyMainContent: true } }),
    signal: AbortSignal.timeout(15000),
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
    const res = await generateChatCompletion({ model: "google/gemini-3.8-flash", messages: [{ role: "user", content: prompt }] });
    const content = res.choices?.[0]?.message?.content;
    const raw = typeof content === "string" ? content : "";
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
    return { rows: [], errors: ["Tomada de Tempo: não consegui ler a programação"] };
  }
}

export async function collectRaces(now = new Date()) {
  const { acquireJobLease } = await import("./jobs.server");
  const release = await acquireJobLease("race-collect");
  if (!release) return { saved: 0, youtube: 0, tomadaDeTempo: 0, errors: ["Coleta já em andamento"] };
  try {
  const [a, b] = await Promise.all([collectYoutube(now), collectTomadaDeTempo(now)]);
  const rows = [...new Map([...a.rows, ...b.rows.filter((r) => isWantedRace(r.series, r.title))].map((r) => [r.external_id, r])).values()];
  if (rows.length) {
    const { error } = await supabaseAdmin.from("race_events").upsert(rows, { onConflict: "external_id" });
    if (error) throw error;
  }
  return { saved: rows.length, youtube: a.rows.length, tomadaDeTempo: b.rows.length, errors: [...a.errors, ...b.errors] };
  } finally { await release(); }
}
