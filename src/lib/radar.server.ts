import { cleanSummary, plainText } from "./official-news";
import { generateChatCompletion } from "@lovable.dev/ai-gateway";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { brtDayStartIso, brtParts, fmtDay, isFiscalNews, MAX_DIGEST_ATTEMPTS, sectionsForRecipient, selectDigestWithFallback, STATE_NAMES, type DigestSection, type NewsItem, type Preferences } from "./radar";
import { renderRecipientDigest } from "./digest-email";
import { GEMINI_NEWS_MODEL, googleFailure } from "./collection-rules";

export async function loadPrefs(): Promise<Preferences & { last_sent_on: string | null }> {
  const { data, error } = await supabaseAdmin.from("user_preferences").select("*").eq("id", 1).maybeSingle();
  if (error) throw error;
  const prefs = data ?? { states: ["BR"], categories: ["tributario"], send_time: "08:00", daily_limit: 5, emails: [], active: true, recipient_sections: {}, last_sent_on: null };
  const savedSections = prefs.recipient_sections as Record<string, DigestSection[]>;
  return { ...prefs, recipient_sections: Object.fromEntries(prefs.emails.map(email => [email, sectionsForRecipient({ recipient_sections: savedSections }, email)])) };
}

export async function loadNews(limit = 100): Promise<NewsItem[]> {
  const { data, error } = await supabaseAdmin.from("news_items").select("*").order("published_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []).map((item) => ({ ...item, title: plainText(item.title), summary: cleanSummary(item.summary), bullets: item.bullets.map(plainText) })).filter(isFiscalNews);
}

const PROMPT = (items: NewsItem[]) =>
  `Você é editor de um briefing fiscal brasileiro. Escreva UM parágrafo curto (máx. 60 palavras), em português, tom sóbrio e prático, abrindo o e-mail do dia e destacando o que o contador/gestor precisa olhar primeiro. Não use markdown.\n\nNotícias:\n${items
    .map((n) => `- [${STATE_NAMES[n.state] ?? n.state}] ${n.title}: ${n.summary}`)
    .join("\n")}`;

/** NVIDIA writes the opening paragraph, with Gemini as reserve; Lovable AI remains test-only. */
export async function writeIntro(items: NewsItem[], allowGateway = false): Promise<{ text: string; engine: string }> {
  if (items.length === 0) return { text: "Nenhuma novidade nos temas e estados que você acompanha hoje.", engine: "nenhum" };
  let nvidiaIssue = "";
  try {
    const { writeNvidiaText } = await import("./news-ai.server");
    const text = await writeNvidiaText(PROMPT(items));
    return { text, engine: "NVIDIA" };
  } catch (e) {
    nvidiaIssue = " · NVIDIA sem resposta";
    console.error("NVIDIA intro error", e);
  }
  const key = process.env["GEMINI_API_KEY"]?.trim();
  let geminiIssue = key ? "" : " (sem chave Gemini)";
  if (key) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_NEWS_MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT(items) }] }], generationConfig: { thinkingConfig: { thinkingBudget: 0 } } }),
        signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        const t = j.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (t) return { text: t, engine: "Gemini (reserva)" };
        geminiIssue = " (Gemini sem resumo)";
      } else {
        const failure = googleFailure(r.status, await r.text(), key);
        geminiIssue = ` (${failure.kind === "cota esgotada" ? failure.message : `Gemini recusou: ${r.status}`})`;
        console.error("Gemini key call failed", failure.message);
      }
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
  return { text: `Hoje são ${items.length} destaques nos temas que você acompanha. Comece por: ${items[0]?.title ?? "os destaques abaixo"}.`, engine: `resumo automático${geminiIssue}${nvidiaIssue}` };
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
  // An interrupted run usually also left its reserved attempt behind; count that interruption once.
  return Math.max(count ?? 0, lost ?? 0);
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
      const { data: pending, error: pendingError } = await supabaseAdmin.from("email_sends").select("id,status,detail,created_at")
        .in("kind", ["daily", "reenvio"]).in("status", ["processando", "resultado_incerto"]).gte("created_at", brtDayStartIso(now));
      if (pendingError) throw pendingError;
      // An attempt cut while still preparing never reached Gmail: close it and retry instead of blocking the day.
      const neverSent = (pending ?? []).filter(row => row.status === "processando" && (row.detail ?? "").includes("preparando briefing") && now.getTime() - new Date(row.created_at).getTime() > 10 * 60_000);
      for (const row of neverSent) {
        const { error: closeError } = await supabaseAdmin.from("email_sends").update({ status: "erro", detail: "Tentativa interrompida antes do envio; nada foi enviado." }).eq("id", row.id).eq("status", "processando");
        if (closeError) throw closeError;
      }
      if ((pending?.length ?? 0) > neverSent.length) return { ...empty, status: "resultado_incerto", detail: "Uma tentativa anterior pode ter sido enviada; confira o Gmail e use o reenvio manual." };
      if (await countDailyFailures(now) >= MAX_DIGEST_ATTEMPTS) return { ...empty, status: "falha_definitiva", detail: "Limite de 3 tentativas automáticas atingido" };
    }
    const attempt = kind === "test" ? 1 : (await countDailyFailures(now)) + 1;
    const { data: reserved, error: reserveError } = await supabaseAdmin.from("email_sends").insert({ kind, recipients: prefs.emails, item_count: 0, status: "processando", detail: `Tentativa ${attempt}: preparando briefing.` }).select("id").single();
    if (reserveError || !reserved) throw reserveError ?? new Error("Não foi possível registrar a tentativa");
    let html = "", engine = "nenhum", itemCount = 0, fallback = false;
    let status = "enviado", detail = `Enviado pelo Gmail para ${prefs.emails.length} destinatário(s).`;
    try {
      if (!prefs.emails.length) throw new Error("Nenhum destinatário cadastrado");
      const wantsNews = prefs.emails.some(email => sectionsForRecipient(prefs, email).includes("tributario"));
      const wantsRaces = prefs.emails.some(email => sectionsForRecipient(prefs, email).includes("automobilismo"));
      const news = wantsNews ? await loadNews(200) : [];
      const selection = wantsNews ? selectDigestWithFallback(news, prefs, now) : { items: [], fallback: false };
      itemCount = selection.items.length;
      fallback = selection.fallback;
      const intro = wantsNews ? await writeIntro(selection.items, kind === "test") : { text: "", engine: "nenhum" };
      engine = intro.engine;
      const introText = `${fallback ? "Sem novidades hoje; confira os destaques recentes ainda disponíveis. " : ""}${intro.text}`;
      const races = wantsRaces ? await (await import("./paddock.server")).loadRaces(now) : [];
      const deliveries = prefs.emails.map(email => ({ email, html: renderRecipientDigest(selection.items, races, introText, now, prefs, email) }));
      html = deliveries.find(delivery => delivery.email.toLowerCase() === "gustavoborges2204@gmail.com")?.html ?? deliveries[0]?.html ?? "";
      const subject = `${kind === "test" ? "[Teste] " : ""}Radar & Paddock — briefing de ${fmtDay(now.toISOString(), { day: "numeric", month: "long" })}`;
      const failures: string[] = [];
      let delivered = 0, uncertain = false;
      // From here on a cut may have reached Gmail, so the attempt no longer reads as "preparando".
      const { error: phaseError } = await supabaseAdmin.from("email_sends").update({ item_count: itemCount, detail: `Tentativa ${attempt}: enviando pelo Gmail.` }).eq("id", reserved.id);
      if (phaseError) throw phaseError;
      for (const delivery of deliveries) {
        try {
          await sendGmail([delivery.email], subject, delivery.html);
          delivered++;
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          uncertain ||= message.includes("resultado incerto");
          failures.push(message);
        }
      }
      if (failures.length) {
        if (delivered || uncertain) throw new Error("Envio parcial ou resultado incerto; confira o Gmail antes de reenviar para evitar duplicidade.");
        throw new Error(failures.join(" | "));
      }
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
