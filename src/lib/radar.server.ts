import { generateChatCompletion } from "@lovable.dev/ai-gateway";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { brtParts, categoryLabel, fmtDay, selectDigestItems, STATE_NAMES, type NewsItem, type Preferences } from "./radar";

export async function loadPrefs(): Promise<Preferences & { last_sent_on: string | null }> {
  const { data, error } = await supabaseAdmin.from("user_preferences").select("*").eq("id", 1).maybeSingle();
  if (error) throw error;
  return data ?? { states: ["BR"], categories: ["tributario"], send_time: "08:00", daily_limit: 5, emails: [], active: true, last_sent_on: null };
}

export async function loadNews(limit = 100): Promise<NewsItem[]> {
  const { data, error } = await supabaseAdmin.from("news_items").select("*").order("published_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return data ?? [];
}

const PROMPT = (items: NewsItem[]) =>
  `Você é editor de um briefing fiscal brasileiro. Escreva UM parágrafo curto (máx. 60 palavras), em português, tom sóbrio e prático, abrindo o e-mail do dia e destacando o que o contador/gestor precisa olhar primeiro. Não use markdown.\n\nNotícias:\n${items
    .map((n) => `- [${STATE_NAMES[n.state] ?? n.state}] ${n.title}: ${n.summary}`)
    .join("\n")}`;

/** Gemini writes the opening paragraph: user's own GEMINI_API_KEY first, then Lovable AI (Gemini), then a plain fallback. */
export async function writeIntro(items: NewsItem[]): Promise<{ text: string; engine: string }> {
  if (items.length === 0) return { text: "Nenhuma novidade nos temas e estados que você acompanha hoje.", engine: "nenhum" };
  const key = process.env["GEMINI_API_KEY"];
  if (key) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT(items) }] }] }),
      });
      if (r.ok) {
        const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        const t = j.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (t) return { text: t, engine: "Gemini (sua chave)" };
      } else console.error("Gemini key call failed", r.status);
    } catch (e) {
      console.error("Gemini key call error", e);
    }
  }
  try {
    const res = await generateChatCompletion({
      model: "google/gemini-3.8-flash",
      messages: [{ role: "user", content: PROMPT(items) }],
    });
    const content = res.choices?.[0]?.message?.content;
    const t = typeof content === "string" ? content.trim() : "";
    if (t) return { text: t, engine: "Gemini (Lovable AI)" };
  } catch (e) {
    console.error("Gateway Gemini error", e);
  }
  return { text: `Hoje são ${items.length} destaques nos temas que você acompanha. Comece por: ${items[0]!.title}.`, engine: "resumo automático" };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderDigestHtml(items: NewsItem[], intro: string, now: Date): string {
  const serif = "Newsreader,Georgia,'Times New Roman',serif";
  const sans = "Inter,Helvetica,Arial,sans-serif";
  const cards = items
    .map(
      (n) => `<tr><td style="padding:0 0 16px"><table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #EAE7E1;border-radius:14px"><tr><td style="padding:22px 24px">
<p style="margin:0 0 8px;font:500 11px ${sans};color:#4A7C59;text-transform:uppercase;letter-spacing:.08em">${esc(STATE_NAMES[n.state] ?? n.state)} · ${esc(categoryLabel(n.category))}${n.tax ? " · " + esc(n.tax) : ""}</p>
<h2 style="margin:0;font:500 20px/1.25 ${serif};color:#24211D">${esc(n.title)}</h2>
<div style="width:40px;height:1px;background:#9A5B32;margin:14px 0"></div>
${n.bullets.length ? `<ul style="margin:0;padding-left:18px;font:16px/1.55 ${serif};color:#24211D">${n.bullets.map((b) => `<li style="margin:0 0 4px">${esc(b)}</li>`).join("")}</ul>` : `<p style="margin:0;font:16px/1.55 ${serif};color:#24211D">${esc(n.summary)}</p>`}
<p style="margin:14px 0 0;font:12px ${sans};color:#7A736A">${n.read_minutes} min de leitura · ${esc(n.source)}${n.url ? ` · <a href="${esc(n.url)}" style="color:#9A5B32">Ler na fonte ↗</a>` : ""}</p>
</td></tr></table></td></tr>`,
    )
    .join("");
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#ffffff"><table width="100%" cellpadding="0" cellspacing="0" style="background:#F9F8F6"><tr><td align="center" style="padding:32px 16px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="padding:0 0 8px;font:500 26px ${serif};color:#24211D">Radar <i style="color:#9A5B32">&amp;</i> Paddock</td></tr>
<tr><td style="padding:0 0 24px;font:12px ${sans};color:#7A736A">Briefing de ${esc(fmtDay(now.toISOString(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</td></tr>
<tr><td style="padding:0 0 24px;font:17px/1.6 ${serif};color:#24211D">${esc(intro)}</td></tr>
${cards || `<tr><td style="font:15px ${sans};color:#7A736A">Nada novo hoje.</td></tr>`}
<tr><td style="padding:16px 0 0;font:11px ${sans};color:#7A736A">Você recebe este e-mail porque ativou o alerta diário no Radar &amp; Paddock.</td></tr>
</table></td></tr></table></body></html>`;
}

/** Builds the digest for the saved preferences and records the attempt. Delivery needs a verified sender domain. */
export async function runDigest(kind: "test" | "daily", now = new Date()) {
  const prefs = await loadPrefs();
  const news = await loadNews();
  const items = selectDigestItems(news, prefs);
  const intro = await writeIntro(items);
  const html = renderDigestHtml(items, intro.text, now);
  const status = "aguardando_dominio";
  const detail = "E-mail montado. O envio real começa quando o domínio de envio for configurado.";
  await supabaseAdmin.from("email_sends").insert({ kind, recipients: prefs.emails, item_count: items.length, status, detail: `${detail} Resumo: ${intro.engine}.` });
  if (kind === "daily") await supabaseAdmin.from("user_preferences").update({ last_sent_on: brtParts(now).date }).eq("id", 1);
  return { html, itemCount: items.length, recipients: prefs.emails, status, engine: intro.engine };
}
