import { generateChatCompletion } from "@lovable.dev/ai-gateway";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CATEGORIES, NATIONAL, STATES, STATE_NAMES, stateRotation } from "./radar";

const FC = "https://connector-gateway.lovable.dev/firecrawl/v2";
type Query = { category: string; q: string; limit?: number; state?: string };
const QUERIES: Query[] = [
  { category: "tributario", q: "reforma tributária IBS CBS notícia" },
  { category: "tributario", q: "ICMS secretaria da fazenda estadual decreto" },
  { category: "tributario", q: "Receita Federal instrução normativa" },
  { category: "trabalhista", q: "eSocial trabalhista previdenciário nova regra" },
  { category: "societario", q: "DREI junta comercial sociedades norma" },
  { category: "contabil", q: "CPC CFC norma contábil" },
  { category: "economia", q: "Copom Selic economia brasileira" },
  { category: "dou", q: "Diário Oficial da União publica tributário" },
];

/** National queries plus a rotating slice of states, so every one of the 27 gets searched over a few runs. */
export function buildQueries(now: Date): Query[] {
  return [
    ...QUERIES,
    ...stateRotation(now).map((s) => ({
      category: "tributario",
      q: `${STATE_NAMES[s]} ICMS norma tributária estadual notícia`,
      limit: 3,
      state: s,
    })),
  ];
}

/** Upper bound on pages read by AI in one run, so a rotating state batch never turns into an open-ended job. */
const MAX_PAGES = 40;

type Page = { url: string; title?: string; markdown?: string; metadata?: Record<string, unknown> };

async function search(q: string, limit = 4): Promise<Page[]> {
  const lk = process.env["LOVABLE_API_KEY"], fk = process.env["FIRECRAWL_API_KEY"];
  if (!lk || !fk) throw new Error("Conexão Firecrawl ausente");
  const r = await fetch(`${FC}/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": fk },
    body: JSON.stringify({ query: q, limit, tbs: "qdr:w", lang: "pt", country: "br", scrapeOptions: { formats: ["markdown"], onlyMainContent: true } }),
  });
  if (!r.ok) throw new Error(`Busca [${r.status}]: ${(await r.text()).slice(0, 160)}`);
  const j = (await r.json()) as { data?: { web?: Page[] } };
  // Only article pages, never a site's home page.
  return (j.data?.web ?? []).filter((p) => p.markdown && new URL(p.url).pathname.length > 8);
}

/** Finds this week's real articles and official notes, and writes a clear summary for each with AI. */
export async function collectNews(now = new Date()) {
  const errors: string[] = [];
  const queries = buildQueries(now);
  const { data: known } = await supabaseAdmin.from("news_items").select("url");
  const seen = new Set((known ?? []).map((k) => k.url));
  const rows: any[] = [];
  let read = 0;
  for (const { category, q, limit, state } of queries) {
    if (read >= MAX_PAGES) break;
    let pages: Page[] = [];
    try {
      pages = (await search(q, limit)).filter((p) => !seen.has(p.url)).slice(0, MAX_PAGES - read);
    } catch (e) {
      errors.push(String(e));
      // Out of workspace credits: every other search would fail the same way, so stop here.
      if (String(e).includes("[402]")) { errors.unshift("sem_creditos"); break; }
      continue;
    }
    for (const p of pages) {
      read++;
      seen.add(p.url);
      const meta = JSON.stringify(p.metadata ?? {}).slice(0, 1500);
      const hint = state ? `Se a notícia for de ${STATE_NAMES[state]}, use "${state}"; senão use a sigla do estado certo ou "${NATIONAL}".` : "";
      const prompt = `Hoje é ${now.toISOString()}. Leia a página abaixo (notícia ou norma oficial brasileira) e responda APENAS JSON:
{"relevant":true|false,"title":"título fiel","summary":"resumo claro e objetivo em 2 a 3 frases: o que mudou, para quem e a partir de quando","bullets":["até 3 pontos práticos"],"published_at":"data ISO de publicação da página ou null","source":"nome do veículo ou órgão","state":"${NATIONAL} ou sigla UF","tax":"ICMS|IBS|CBS|ISS|IR|... ou null","category":"${CATEGORIES.map((c) => c.id).join("|")}"}
relevant=false se não for uma notícia/norma específica (ex.: página inicial, lista, propaganda). Não invente a data: use a da página/metadados, senão null. ${hint}
URL: ${p.url}
Metadados: ${meta}
${p.markdown!.slice(0, 6000)}`;
      try {
        const res = await generateChatCompletion({ model: "google/gemini-3.8-flash", messages: [{ role: "user", content: prompt }] });
        const c = res.choices?.[0]?.message?.content;
        const m = (typeof c === "string" ? c : "").match(/\{[\s\S]*\}/);
        const e = JSON.parse(m ? m[0] : "{}");
        const d = new Date(e.published_at);
        if (!e.relevant || !e.title || !e.summary || isNaN(d.getTime()) || d > now || now.getTime() - d.getTime() > 14 * 864e5) continue;
        const st = [NATIONAL, ...STATES].includes(e.state) ? e.state : NATIONAL;
        const cat = CATEGORIES.some((x) => x.id === e.category) ? e.category : category;
        rows.push({
          title: String(e.title).slice(0, 240), summary: String(e.summary).slice(0, 900),
          bullets: (Array.isArray(e.bullets) ? e.bullets : []).slice(0, 3).map((b: unknown) => String(b).slice(0, 240)),
          source: String(e.source || new URL(p.url).hostname).slice(0, 80), url: p.url, state: st, category: cat,
          tax: e.tax ? String(e.tax).slice(0, 20) : null, read_minutes: Math.max(1, Math.round(p.markdown!.split(/\s+/).length / 220)),
          published_at: d.toISOString(),
        });
      } catch (err) { errors.push(`IA: ${String(err).slice(0, 120)}`); }
    }
  }
  if (rows.length) {
    const { error } = await supabaseAdmin.from("news_items").upsert(rows, { onConflict: "url" });
    if (error) throw error;
  }
  return { saved: rows.length, errors, states: queries.filter((x) => x.state).map((x) => x.state) };
}
