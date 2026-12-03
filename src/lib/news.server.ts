import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CATEGORIES, NATIONAL, STATES, STATE_NAMES, stateRotation } from "./radar";

type Group = { label: string; topics: string; states?: string[] };

/** One Gemini search per group: federal tax, other themes, and a rotating batch of 9 states. */
export function buildGroups(now: Date): Group[] {
  const batch = stateRotation(now);
  return [
    { label: "federal", topics: "reforma tributária (IBS, CBS, IS), Receita Federal (instruções normativas, prazos, obrigações acessórias), CONFAZ (convênios ICMS), Diário Oficial da União em matéria tributária" },
    { label: "temas", topics: "trabalhista e previdenciário (eSocial, FGTS Digital), societário (DREI, juntas comerciais), contabilidade (CPC, CFC, IFRS), economia (Copom, Selic, inflação)" },
    { label: "estados", topics: `normas e notícias de ICMS e tributação estadual das Secretarias da Fazenda de: ${batch.map((s) => STATE_NAMES[s]).join(", ")}`, states: batch },
  ];
}

type Extract = { title?: string; summary?: string; bullets?: unknown; url?: string; published_at?: string; source?: string; state?: string; tax?: string | null; category?: string };

class QuotaError extends Error {}

async function geminiSearch(g: Group, now: Date): Promise<Extract[]> {
  const key = process.env["GEMINI_API_KEY"];
  if (!key) throw new QuotaError("GEMINI_API_KEY não configurada");
  const prompt = `Hoje é ${now.toISOString().slice(0, 10)}. Use a Pesquisa Google para achar as notícias e normas oficiais brasileiras mais recentes (últimos 7 dias) sobre: ${g.topics}.
Responda APENAS um array JSON (até 8 itens), sem markdown:
[{"title":"título fiel","summary":"resumo claro e objetivo em 2 a 3 frases: o que mudou, para quem e a partir de quando","bullets":["até 3 pontos práticos"],"url":"link direto da notícia ou da norma (nunca página inicial)","published_at":"data ISO de publicação","source":"veículo ou órgão","state":"${NATIONAL} ou sigla UF","tax":"ICMS|IBS|CBS|ISS|IR|... ou null","category":"${CATEGORIES.map((c) => c.id).join("|")}"}]
Não invente links nem datas; omita o item se não tiver certeza.`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
  });
  if (r.status === 429 || r.status === 403) throw new QuotaError(`Gemini [${r.status}]`);
  if (!r.ok) throw new Error(`Gemini [${r.status}]: ${(await r.text()).slice(0, 160)}`);
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  const m = text.match(/\[[\s\S]*\]/);
  const arr: unknown = m ? JSON.parse(m[0]) : [];
  return Array.isArray(arr) ? (arr as Extract[]) : [];
}

/** True when the link opens a real page (not a home page). */
async function linkWorks(url: string): Promise<string | null> {
  try {
    const u = new URL(url);
    if (u.pathname.length <= 8) return null;
    const r = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
    return r.ok ? r.url || url : null;
  } catch { return null; }
}

type Row = { title: string; summary: string; bullets: string[]; source: string; url: string; state: string; category: string; tax: string | null; read_minutes: number; published_at: string };

function toRow(e: Extract, url: string, now: Date, fallbackCategory: string): Row | null {
  const d = new Date(String(e.published_at));
  if (!e.title || !e.summary || isNaN(d.getTime()) || d.getTime() > now.getTime() + 864e5 || now.getTime() - d.getTime() > 14 * 864e5) return null;
  const summary = String(e.summary).slice(0, 900);
  return {
    title: String(e.title).slice(0, 240), summary,
    bullets: (Array.isArray(e.bullets) ? e.bullets : []).slice(0, 3).map((b) => String(b).slice(0, 240)),
    source: String(e.source || new URL(url).hostname).slice(0, 80), url,
    state: [NATIONAL, ...STATES].includes(e.state as never) ? String(e.state) : NATIONAL,
    category: CATEGORIES.some((x) => x.id === e.category) ? String(e.category) : fallbackCategory,
    tax: e.tax ? String(e.tax).slice(0, 20) : null,
    read_minutes: Math.max(1, Math.round(summary.split(/\s+/).length / 60)),
    published_at: d.toISOString(),
  };
}

// Open official/public feeds used when Gemini is out of quota or its search fails.
const FEEDS = [
  { url: "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/RSS", source: "Receita Federal", category: "tributario", all: true },
  { url: "https://www.camara.leg.br/noticias/rss/dinamico/ECONOMIA", source: "Agência Câmara", category: "tributario", all: false },
  { url: "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml", source: "Agência Brasil", category: "economia", all: false },
];
const FISCAL = /tribut|imposto|icms|ibs\b|cbs\b|iss\b|ipi\b|irpf|irpj|receita federal|confaz|sefaz|fiscal|nota fiscal|simples nacional|esocial|fgts|contribui/i;
const TAX = /\b(ICMS|IBS|CBS|ISS|IPI|IRPF|IRPJ|PIS|COFINS|IOF|ITR)\b/;

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return (m?.[1] ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
};

/** Reads the official feeds and keeps the agency's own summary. */
export async function collectFromFeeds(now: Date, seen: Set<string>): Promise<{ rows: Row[]; errors: string[] }> {
  const rows: Row[] = [], errors: string[] = [];
  for (const f of FEEDS) {
    try {
      const r = await fetch(f.url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`[${r.status}]`);
      const xml = await r.text();
      for (const block of xml.split(/<item[\s>]/i).slice(1)) {
        const title = tag(block, "title"), link = tag(block, "link"), desc = tag(block, "description");
        const date = tag(block, "dc:date") || tag(block, "pubDate");
        if (!title || !link || !desc || desc.length < 40 || seen.has(link)) continue;
        if (!f.all && !FISCAL.test(`${title} ${desc}`)) continue;
        const row = toRow({ title, summary: desc, bullets: [], published_at: date, source: f.source, state: NATIONAL, tax: title.match(TAX)?.[1] ?? desc.match(TAX)?.[1] ?? null, category: FISCAL.test(title + desc) ? "tributario" : f.category }, link, now, f.category);
        if (row) { rows.push(row); seen.add(link); }
      }
    } catch (e) { errors.push(`${f.source}: ${String(e).slice(0, 120)}`); }
  }
  return { rows, errors };
}

/** Collects news with Gemini + Google Search (user's own key, no workspace credits); falls back to official feeds. */
export async function collectNews(now = new Date()) {
  const errors: string[] = [];
  const groups = buildGroups(now);
  const { data: known } = await supabaseAdmin.from("news_items").select("url");
  const seen = new Set((known ?? []).map((k) => k.url as string));
  let rows: Row[] = [];
  let engine = "Gemini + Google Search";
  let geminiFailed = false;
  for (const g of groups) {
    try {
      const found = await geminiSearch(g, now);
      for (const e of found) {
        if (!e.url || seen.has(e.url)) continue;
        const url = await linkWorks(e.url);
        if (!url || seen.has(url)) continue;
        const row = toRow(e, url, now, "tributario");
        if (row) { rows.push(row); seen.add(url); seen.add(e.url); }
      }
    } catch (e) {
      errors.push(String(e).slice(0, 160));
      geminiFailed = true;
      if (e instanceof QuotaError) break;
    }
  }
  if (geminiFailed || rows.length === 0) {
    const feed = await collectFromFeeds(now, seen);
    rows = [...rows, ...feed.rows];
    errors.push(...feed.errors);
    engine = rows.length && !feed.rows.length ? engine : geminiFailed ? "fontes oficiais (RSS)" : `${engine} + fontes oficiais`;
  }
  if (rows.length) {
    const { error } = await supabaseAdmin.from("news_items").upsert(rows, { onConflict: "url" });
    if (error) throw error;
  }
  return { saved: rows.length, engine, errors, states: groups.flatMap((g) => g.states ?? []) };
}
