import { plainText } from "./official-news";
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
  return (data ?? []).map((item) => ({ ...item, title: plainText(item.title), summary: plainText(item.summary), bullets: item.bullets.map(plainText) }));
}

const PROMPT = (items: NewsItem[]) =>
  `Você é editor de um briefing fiscal brasileiro. Escreva UM parágrafo curto (máx. 60 palavras), em português, tom sóbrio e prático, abrindo o e-mail do dia e destacando o que o contador/gestor precisa olhar primeiro. Não use markdown.\n\nNotícias:\n${items
    .map((n) => `- [${STATE_NAMES[n.state] ?? n.state}] ${n.title}: ${n.summary}`)
    .join("\n")}`;

/** Gemini writes the opening paragraph: user's own GEMINI_API_KEY first, then Lovable AI (Gemini), then a plain fallback. */
export async function writeIntro(items: NewsItem[], allowGateway = false): Promise<{ text: string; engine: string }> {
  if (items.length === 0) return { text: "Nenhuma novidade nos temas e estados que você acompanha hoje.", engine: "nenhum" };
  const key = process.env["GEMINI_API_KEY"]?.trim();
  let geminiIssue = key ? "" : " (sem chave Gemini)";
  if (key) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT(items) }] }], generationConfig: { thinkingConfig: { thinkingBudget: 0 } } }),
        signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        const t = j.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (t) return { text: t, engine: "Gemini (sua chave)" };
      } else { geminiIssue = ` (Gemini recusou: ${r.status})`; console.error("Gemini key call failed", r.status, (await r.text()).slice(0, 300)); }
    } catch (e) {
      geminiIssue = " (Gemini sem resposta)";
      console.error("Gemini key call error", e);
    }
  }
  if (allowGateway) try {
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
  return { text: `Hoje são ${items.length} destaques nos temas que você acompanha. Comece por: ${items[0]?.title ?? "os destaques abaixo"}.`, engine: `resumo automático${geminiIssue}` };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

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
  let r: Response;
  try { r = await fetch(`${GMAIL_URL}/users/me/messages/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": gmailKey, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(15000),
  }); } catch { throw new Error("Gmail: resultado incerto após perda de conexão; confira os enviados antes de reenviar."); }
  if (!r.ok) {
    const body = await r.text();
    console.error(`Gmail send failed [${r.status}]: ${body}`);
    throw new Error(r.status >= 500 ? `Gmail: resultado incerto (${r.status}); confira os enviados antes de reenviar.` : `Gmail recusou o envio (${r.status}): ${body.slice(0, 500)}`);
  }
}

/** Failed daily attempts (automatic or manual resend) in the current Brasília day. */
export async function countDailyFailures(now = new Date()): Promise<number> {
  const { count, error } = await supabaseAdmin.from("email_sends").select("id", { count: "exact", head: true })
    .in("kind", ["daily", "reenvio"]).gte("created_at", brtDayStartIso(now));
  if (error) throw error;
  // A run killed before reserving its attempt still counts, so the next hour retries instead of hanging.
  const { count: lost, error: runsError } = await supabaseAdmin.from("job_runs").select("id", { count: "exact", head: true })
    .eq("job", "daily-digest").eq("status", "interrompido").gte("started_at", brtDayStartIso(now));
  if (runsError) throw runsError;
  return (count ?? 0) + (lost ?? 0);
}

/** Definitive or interrupted delivery remains visible until a later daily resend succeeds. */
export async function loadDigestAlert(now = new Date()) {
  const { data, error } = await supabaseAdmin.from("email_sends").select("status, detail, created_at")
    .in("kind", ["daily", "reenvio"]).gte("created_at", brtDayStartIso(now)).order("created_at", { ascending: false });
  if (error) throw error;
  const rows = data ?? [];
  const latest = rows[0];
  if (!latest || latest.status === "enviado") return null;
  const interrupted = latest.status === "processando" && now.getTime() - new Date(latest.created_at).getTime() > 20 * 60_000;
  const unknown = latest.status === "resultado_incerto";
  if (!interrupted && !unknown && !rows.some((r) => r.status === "falha_definitiva")) return null;
  return { detail: interrupted ? "Execução interrompida; confira o Gmail antes de reenviar para evitar duplicidade." : latest.detail ?? "Falha no envio", at: latest.created_at, attempts: rows.length };
}

/** Reserves an attempt before generation, so even preparation failures count toward the daily cap. */
export async function runDigest(kind: "test" | "daily" | "reenvio", now = new Date()) {
  const { acquireJobLease } = await import("./jobs.server");
  const release = await acquireJobLease("digest-send");
  const empty = { html: "", itemCount: 0, recipients: [] as string[], detail: "Envio já em andamento", engine: "nenhum", fallback: false };
  if (!release) return { ...empty, status: "em_andamento" };
  try {
    const prefs = await loadPrefs();
    if (kind === "daily") {
      if (prefs.last_sent_on === brtParts(now).date || !prefs.active) return { ...empty, status: "ignorado", detail: "Briefing já enviado ou alerta pausado" };
      const { data: pending, error: pendingError } = await supabaseAdmin.from("email_sends").select("id")
        .in("kind", ["daily", "reenvio"]).in("status", ["processando", "resultado_incerto"]).gte("created_at", brtDayStartIso(now)).limit(1);
      if (pendingError) throw pendingError;
      if (pending?.length) return { ...empty, status: "resultado_incerto", detail: "Uma tentativa anterior pode ter sido enviada; confira o Gmail e use o reenvio manual." };
      if (await countDailyFailures(now) >= MAX_DIGEST_ATTEMPTS) return { ...empty, status: "falha_definitiva", detail: "Limite de 3 tentativas automáticas atingido" };
    }
    const attempt = kind === "test" ? 1 : (await countDailyFailures(now)) + 1;
    const { data: reserved, error: reserveError } = await supabaseAdmin.from("email_sends").insert({ kind, recipients: prefs.emails, item_count: 0, status: "processando", detail: `Tentativa ${attempt}: preparando briefing.` }).select("id").single();
    if (reserveError || !reserved) throw reserveError ?? new Error("Não foi possível registrar a tentativa");
    let html = "", engine = "nenhum", itemCount = 0, fallback = false;
    let status = "enviado", detail = `Enviado pelo Gmail para ${prefs.emails.length} destinatário(s).`;
    try {
      const news = await loadNews(200);
      const selection = selectDigestWithFallback(news, prefs, now);
      itemCount = selection.items.length;
      fallback = selection.fallback;
      const intro = await writeIntro(selection.items, kind === "test");
      engine = intro.engine;
      html = renderDigestHtml(selection.items, `${fallback ? "Sem novidades hoje; confira os destaques recentes ainda disponíveis. " : ""}${intro.text}`, now);
      if (!prefs.emails.length) throw new Error("Nenhum destinatário cadastrado");
      const subject = `${kind === "test" ? "[Teste] " : ""}Radar & Paddock — briefing de ${fmtDay(now.toISOString(), { day: "numeric", month: "long" })}`;
      await sendGmail(prefs.emails, subject, html);
    } catch (e) {
      detail = e instanceof Error ? e.message : "Falha ao preparar ou enviar o briefing";
      status = detail.includes("resultado incerto") ? "resultado_incerto" : kind !== "test" && attempt >= MAX_DIGEST_ATTEMPTS ? "falha_definitiva" : "erro";
    }
    const { error: recordError } = await supabaseAdmin.from("email_sends").update({ item_count: itemCount, status, detail: `Tentativa ${attempt}: ${detail} Resumo: ${engine}.${fallback ? " Destaques recentes (sem novidades hoje)." : ""}` }).eq("id", reserved.id);
    if (recordError) throw recordError;
    if (kind !== "test" && status === "enviado") {
      const { error: prefsError } = await supabaseAdmin.from("user_preferences").update({ last_sent_on: brtParts(now).date }).eq("id", 1);
      if (prefsError) throw prefsError;
    }
    return { html, itemCount, recipients: prefs.emails, status, detail, engine, fallback };
  } finally { await release(); }
}
