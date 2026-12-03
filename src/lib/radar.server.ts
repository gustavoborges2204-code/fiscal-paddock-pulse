import { generateChatCompletion } from "@lovable.dev/ai-gateway";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { brtDayStartIso, brtParts, categoryLabel, fmtDay, MAX_DIGEST_ATTEMPTS, selectDigestWithFallback, STATE_NAMES, type NewsItem, type Preferences } from "./radar";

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
<p style="margin:0 0 12px;font:16px/1.6 ${serif};color:#24211D">${esc(n.summary)}</p>
${n.bullets.length ? `<ul style="margin:0;padding-left:18px;font:15px/1.5 ${serif};color:#4A453E">${n.bullets.map((b) => `<li style="margin:0 0 4px">${esc(b)}</li>`).join("")}</ul>` : ""}
<p style="margin:14px 0 0;font:12px ${sans};color:#7A736A">Publicado em ${esc(fmtDay(n.published_at, { day: "numeric", month: "long", year: "numeric" }))} · ${esc(n.source)}${n.url ? ` · <a href="${esc(n.url)}" style="color:#9A5B32">Ler na fonte ↗</a>` : ""}</p>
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

const GMAIL_URL = "https://connector-gateway.lovable.dev/google_mail/gmail/v1";
const b64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));
const hdr = (v: string) => (/^[\x00-\x7F]*$/.test(v) ? v : `=?UTF-8?B?${b64(v)}?=`);

/** Sends one HTML e-mail through the linked Gmail connection. */
export async function sendGmail(to: string[], subject: string, html: string): Promise<void> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const gmailKey = process.env["GOOGLE_MAIL_API_KEY"];
  if (!lovableKey || !gmailKey) throw new Error("Conexão do Gmail não configurada");
  const raw = b64(
    [`To: ${to.join(", ")}`, `Subject: ${hdr(subject)}`, "MIME-Version: 1.0", 'Content-Type: text/html; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", b64(html).replace(/.{76}/g, "$&\r\n")].join("\r\n"),
  ).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const r = await fetch(`${GMAIL_URL}/users/me/messages/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": gmailKey, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
  });
  if (!r.ok) {
    const body = await r.text();
    console.error(`Gmail send failed [${r.status}]: ${body}`);
    throw new Error(`Gmail recusou o envio (${r.status})`);
  }
}

/** Failed daily attempts (automatic or manual resend) in the current Brasília day. */
export async function countDailyFailures(now = new Date()): Promise<number> {
  const { count } = await supabaseAdmin.from("email_sends").select("id", { count: "exact", head: true })
    .in("kind", ["daily", "reenvio"]).in("status", ["erro", "falha_definitiva"]).gte("created_at", brtDayStartIso(now));
  return count ?? 0;
}

/** Today's definitive failure, unless a later send succeeded. */
export async function loadDigestAlert(now = new Date()) {
  const { data } = await supabaseAdmin.from("email_sends").select("status, detail, created_at")
    .in("kind", ["daily", "reenvio"]).gte("created_at", brtDayStartIso(now)).order("created_at", { ascending: false });
  const rows = data ?? [];
  const latest = rows[0];
  if (!latest || latest.status === "enviado" || !rows.some((r) => r.status === "falha_definitiva")) return null;
  return { detail: latest.detail ?? "Falha no envio", at: latest.created_at, attempts: rows.length };
}

/** Builds the digest for the saved preferences, sends it via Gmail and records the attempt. */
export async function runDigest(kind: "test" | "daily" | "reenvio", now = new Date()) {
  const prefs = await loadPrefs();
  const news = await loadNews();
  const { items, fallback } = selectDigestWithFallback(news, prefs);
  const intro = await writeIntro(items);
  const html = renderDigestHtml(items, intro.text, now);
  let status: "enviado" | "erro" | "falha_definitiva" | "sem_destinatarios" = "enviado";
  let detail = `Enviado pelo Gmail para ${prefs.emails.length} destinatário(s).`;
  if (prefs.emails.length === 0) {
    status = "sem_destinatarios";
    detail = "Nenhum destinatário cadastrado.";
  } else {
    const subject = `${kind === "test" ? "[Teste] " : ""}Radar & Paddock — briefing de ${fmtDay(now.toISOString(), { day: "numeric", month: "long" })}`;
    try {
      await sendGmail(prefs.emails, subject, html);
    } catch (e) {
      detail = e instanceof Error ? e.message : "Falha no envio";
      status = kind === "daily" && (await countDailyFailures(now)) + 1 >= MAX_DIGEST_ATTEMPTS ? "falha_definitiva" : "erro";
    }
  }
  const note = `${detail}${fallback ? " Sem notícias novas nos filtros: usados os destaques mais recentes." : ""} Resumo: ${intro.engine}.`;
  await supabaseAdmin.from("email_sends").insert({ kind, recipients: prefs.emails, item_count: items.length, status, detail: note });
  if (kind !== "test" && status === "enviado") await supabaseAdmin.from("user_preferences").update({ last_sent_on: brtParts(now).date }).eq("id", 1);
  return { html, itemCount: items.length, recipients: prefs.emails, status, detail, engine: intro.engine, fallback };
}
