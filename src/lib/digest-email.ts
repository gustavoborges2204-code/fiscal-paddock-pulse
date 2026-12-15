import { categoryLabel, fmtDay, newsImpact, STATE_NAMES, type NewsItem } from "./radar";

const APP_NEWS_URL = "https://fiscal-paddock-pulse.lovable.app/tributario?f=todos";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

const IMPACT = {
  alto: { label: "Impacto alto", color: "#A13D32", background: "#F8EAE7" },
  medio: { label: "Impacto médio", color: "#9A5B32", background: "#F4ECE5" },
  baixo: { label: "Impacto baixo", color: "#4A7C59", background: "#EAF1EB" },
} as const;

/** Responsive, table-based HTML for Gmail; the opening summary and app CTA stay prominent. */
export function renderDigestHtml(items: NewsItem[], intro: string, now: Date): string {
  const serif = "Newsreader,Georgia,'Times New Roman',serif";
  const sans = "Inter,Helvetica,Arial,sans-serif";
  const cards = items.map((n) => {
    const impact = IMPACT[newsImpact(n)];
    return `<tr><td style="padding:0 0 16px"><table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #EAE7E1;border-radius:14px"><tr><td style="padding:22px 24px">
<p style="margin:0 0 10px;font:500 11px ${sans};color:#4A7C59;text-transform:uppercase;letter-spacing:.08em">${esc(STATE_NAMES[n.state] ?? n.state)} · ${esc(categoryLabel(n.category))}${n.tax ? " · " + esc(n.tax) : ""}</p>
<p style="margin:0 0 12px"><span style="display:inline-block;padding:5px 9px;border-radius:999px;background:${impact.background};color:${impact.color};font:600 11px ${sans}">${impact.label}</span></p>
<h2 style="margin:0;font:500 20px/1.25 ${serif};color:#24211D">${esc(n.title)}</h2>
<div style="width:40px;height:1px;background:#9A5B32;margin:14px 0"></div>
<p style="margin:0 0 12px;font:16px/1.6 ${serif};color:#24211D">${esc(n.summary)}</p>
${n.acts?.length ? `<ul style="margin:0;padding-left:18px;font:15px/1.5 ${serif};color:#4A453E">${n.acts.map((act) => `<li style="margin:0 0 4px">${act.url ? `<a href="${esc(act.url)}" style="color:#9A5B32">${esc(act.title)}</a>` : esc(act.title)}</li>`).join("")}</ul>` : n.bullets.length ? `<ul style="margin:0;padding-left:18px;font:15px/1.5 ${serif};color:#4A453E">${n.bullets.map((b) => `<li style="margin:0 0 4px">${esc(b)}</li>`).join("")}</ul>` : ""}
<p style="margin:14px 0 0;font:12px ${sans};color:#7A736A">Publicado em ${esc(fmtDay(n.published_at, { day: "numeric", month: "long", year: "numeric" }))} · ${esc(n.source)}${n.url ? ` · <a href="${esc(n.url)}" style="color:#9A5B32">Ler na fonte ↗</a>` : ""}</p>
</td></tr></table></td></tr>`;
  }).join("");
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#ffffff"><table width="100%" cellpadding="0" cellspacing="0" style="background:#F9F8F6"><tr><td align="center" style="padding:32px 16px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="padding:0 0 8px;font:500 26px ${serif};color:#24211D">Radar <i style="color:#9A5B32">&amp;</i> Paddock</td></tr>
<tr><td style="padding:0 0 24px;font:12px ${sans};color:#7A736A">Briefing de ${esc(fmtDay(now.toISOString(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</td></tr>
<tr><td style="padding:0 0 24px"><table width="100%" cellpadding="0" cellspacing="0" style="background:#F1EEE8;border-left:3px solid #9A5B32;border-radius:10px"><tr><td style="padding:18px 20px"><p style="margin:0 0 7px;font:600 11px ${sans};letter-spacing:.12em;color:#9A5B32">RESUMO DO DIA</p><p style="margin:0;font:17px/1.6 ${serif};color:#24211D">${esc(intro)}</p></td></tr></table></td></tr>
${cards || `<tr><td style="font:15px ${sans};color:#7A736A">Nada novo hoje.</td></tr>`}
<tr><td align="center" style="padding:12px 0 24px"><a href="${APP_NEWS_URL}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#24211D;color:#ffffff;text-decoration:none;font:600 13px ${sans}">Ver todas as notícias no app ↗</a></td></tr>
<tr><td style="padding:16px 0 0;border-top:1px solid #EAE7E1;font:11px/1.6 ${sans};color:#7A736A">Você recebe este e-mail porque ativou o alerta diário no Radar &amp; Paddock. <a href="${APP_NEWS_URL}" style="color:#9A5B32">Abrir o Radar Fiscal</a>.</td></tr>
</table></td></tr></table></body></html>`;
}
