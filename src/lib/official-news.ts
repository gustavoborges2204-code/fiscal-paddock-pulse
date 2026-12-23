import { parseHTML } from "linkedom";
import { XMLParser } from "fast-xml-parser";
import { z } from "zod";

export const officialUrl = (raw: string): boolean => {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password && (!u.port || u.port === "443") &&
      /(^|\.)(gov\.br|leg\.br|ebc\.com\.br|cfc\.org\.br|cpc\.org\.br|ifrs\.org|tributosemacucar\.com\.br|agenciapara\.com\.br)$/.test(u.hostname) && u.pathname.length > 1;
  } catch { return false; }
};

export function plainText(html: string): string {
  let text = html;
  // Some official feeds double-encode their HTML; decode fully before stripping markup.
  for (let pass = 0; pass < 4; pass++) {
    const { document } = parseHTML(`<html><body>${text}</body></html>`);
    const decoded = document.body.textContent ?? "";
    if (decoded === text) break;
    text = decoded;
  }
  return text.replace(/\s+/g, " ").trim();
}

/** Removes feed navigation leftovers and never leaves a summary halfway through a sentence. */
export function cleanSummary(html: string, maxLength = 900): string {
  let text = plainText(html);
  const leftover = text.search(/\s(?:continuar?\s+lendo|continue\s+lendo|leia\s+(?:mais|a\s+mat[eé]ria\s+completa)|not[ií]cias\s+relacionadas\s*:|veja\s+tamb[eé]m\s*:|saiba\s+mais\s*:)/i);
  if (leftover >= 0) text = text.slice(0, leftover).trim();
  if (text.length > maxLength) text = text.slice(0, maxLength + 1);
  let sentenceEnd = -1;
  let endLength = 0;
  for (const match of text.matchAll(/[.!?](?:["'”’)\]]+)?/g)) {
    const index = match.index;
    if (index === undefined) continue;
    if (match[0][0] === ".") {
      const before = text.slice(0, index);
      const after = text.slice(index + 1);
      if (/\d$/.test(before) && /^\d/.test(after)) continue; // dotted dates and decimal numbers
      if (/(?:^|\s)(?:arts?|inc|par|págs?|cap|seç|sec|vol|dra?|sra?|srta|profa?|cf|ex|ed|fls?|tel|res|proc|juiz|min|rev|adv)$/i.test(before)) continue;
      if (/^\.{2}/.test(after) || before.endsWith(".")) continue; // an ellipsis is not a complete sentence
    }
    sentenceEnd = index;
    endLength = match[0].length;
  }
  if (sentenceEnd >= 0) return text.slice(0, sentenceEnd + endLength).trim();
  if (text.length > maxLength) return text.slice(0, maxLength).replace(/\s+\S*$/, "").trim();
  return text.trim();
}

const rssItem = z.object({ title: z.coerce.string(), link: z.string(), description: z.coerce.string().optional(), "dc:date": z.string().optional(), pubDate: z.string().optional() });
export function feedEntries(xml: string) {
  const { document } = parseHTML(xml);
  const atom = Array.from(document.querySelectorAll("feed entry"));
  if (atom.length) return atom.map(entry => ({
    title: plainText(entry.querySelector("title")?.textContent ?? ""),
    url: entry.querySelector('link[rel="alternate"],link[href]')?.getAttribute("href") ?? "",
    summary: plainText(entry.querySelector("summary,content")?.textContent ?? ""),
    published_at: entry.querySelector("published")?.textContent ?? "",
  }));
  const parser = new XMLParser({ ignoreAttributes: true, processEntities: true, parseTagValue: false });
  const root: unknown = parser.parse(xml);
  const parsed = z.object({ rss: z.object({ channel: z.object({ item: z.unknown().optional() }) }).optional(), "rdf:RDF": z.object({ item: z.unknown().optional() }).optional() }).parse(root);
  const items = parsed.rss?.channel.item ?? parsed["rdf:RDF"]?.item ?? [];
  return (Array.isArray(items) ? items : [items]).flatMap((raw: unknown) => {
    const r = rssItem.safeParse(raw);
    if (!r.success) return [];
    const item = r.data;
    const stamp = item["dc:date"] ?? item.pubDate ?? "";
    return [{ title: plainText(item.title), url: item.link.trim().replace(/^http:/, "https:"), summary: plainText(item.description ?? ""), published_at: isNaN(new Date(stamp).getTime()) ? textDate(stamp) : stamp }];
  });
}

function jsonDate(value: unknown): string | null {
  if (Array.isArray(value)) {
    for (const child of value) { const d = jsonDate(child); if (d) return d; }
  } else if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj["datePublished"] === "string") return obj["datePublished"];
    if (obj["@graph"]) return jsonDate(obj["@graph"]);
  }
  return null;
}

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const two = (value: string | undefined, fallback = "00") => (value ?? fallback).padStart(2, "0");
/** Reads the first Brazilian date written in page text ("17/12/2026 14h30" or "17 de dezembro de 2026"). */
export function textDate(text: string): string {
  const time = String.raw`(?:\s*(?:às|as|-|–|,)?\s*([01]?\d|2[0-3])[:h]([0-5]\d))?`;
  const numeric = text.match(new RegExp(String.raw`\b(\d{1,2})[/.](\d{1,2})[/.](20\d{2})\b` + time, "i"));
  const written = text.match(new RegExp(String.raw`\b(\d{1,2})º?\s+de\s+(${MONTHS.join("|")}|marco)\s+de\s+(20\d{2})` + time, "i"));
  const useNumeric = numeric && (!written || (numeric.index ?? 0) < (written.index ?? 0));
  if (useNumeric && numeric) {
    if (Number(numeric[2]) < 1 || Number(numeric[2]) > 12 || Number(numeric[1]) < 1 || Number(numeric[1]) > 31) return "";
    return `${numeric[3]}-${two(numeric[2])}-${two(numeric[1])}T${two(numeric[4])}:${two(numeric[5])}:00-03:00`;
  }
  if (!written) return "";
  const month = Math.max(0, MONTHS.indexOf((written[2] ?? "").toLowerCase().replace("marco", "março"))) + 1;
  return `${written[3]}-${two(String(month))}-${two(written[1])}T${two(written[4])}:${two(written[5])}:00-03:00`;
}

/** Publication date comes from the article, never the generated answer or a modification timestamp. */
export function articleDetails(html: string) {
  const { document } = parseHTML(html);
  let published_at = document.querySelector('meta[property="article:published_time"],meta[name="date"],meta[name="DC.date.issued"],meta[name="dcterms.created"],meta[itemprop="datePublished"]')?.getAttribute("content") ??
    document.querySelector('time[datetime]')?.getAttribute("datetime") ?? "";
  if (!published_at) for (const node of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { published_at = jsonDate(JSON.parse(node.textContent ?? "null")) ?? ""; } catch { /* malformed metadata is not a date */ }
    if (published_at) break;
  }
  const text = document.body?.textContent ?? "";
  if (!published_at) {
    const m = text.match(/Publicado(?:\s+em)?\s*:?\s*(\d{2})[/.](\d{2})[/.](\d{2,4})(?:\s+(\d{2})[:h](\d{2}))?/i);
    if (m) published_at = `${m[3]?.length === 2 ? "20" : ""}${m[3]}-${m[2]}-${m[1]}T${m[4] ?? "00"}:${m[5] ?? "00"}:00-03:00`;
  }
  if (!published_at) {
    const stamp = document.querySelector("#conteudo .pull-right")?.textContent?.trim() ?? "";
    if (stamp) {
      const date = new Date(stamp.replace("BRT", "GMT-0300"));
      if (!isNaN(date.getTime())) published_at = date.toISOString();
    }
  }
  if (!published_at) published_at = textDate(document.querySelector("article,main,#content,.conteudo")?.textContent ?? "") || textDate(text);
  const heading = plainText(document.querySelector("h1,.headline h3")?.textContent ?? "");
  const shared = plainText(document.querySelector('meta[property="og:title"]')?.getAttribute("content") ?? "").replace(/\s+\|\s+[^|]{1,50}$/, "");
  // Some portals put the site name (or a section label) in the first heading; the shared title is the article's.
  const title = shared.length >= 15 && (heading.length < 15 || (heading !== shared && heading.includes(shared)) || /^(?:secretaria|sefaz|governo|not[ií]cias)\b/i.test(heading)) ? shared : heading || shared;
  let summary = document.querySelector('meta[name="description"],meta[property="og:description"]')?.getAttribute("content") ?? "";
  if (/site oficial|portal oficial|comunicados importantes/i.test(summary)) summary = "";
  if (summary.trim().length < 40) summary = document.querySelector("#conteudo i p")?.textContent ?? "";
  if (summary.trim().length < 40) summary = Array.from(document.querySelectorAll("article p,#parent-fieldname-text p,.texto-dou p,.conteudo p,main p,.com-content-article__body p,.noticia-texto p")).map((p) => p.textContent ?? "").find((p) => p.trim().length > 80) ?? "";
  const links = Array.from(document.querySelectorAll("a[href]")).map((a) => ({ href: a.getAttribute("href") ?? "", text: (a.textContent ?? "").trim() }));
  return { title, summary: plainText(summary), published_at, links };
}

const GENERIC_ARTICLE = /\/\d{4}(?:\/|$)|\/noticias?\/[^/]+|\/Noticia(?:s)?\/[^/]+|\/CPC\/|\/news-and-events\/news\/|\/announcements\/\d+-|\/w\/[^/]+/i;
/** Article links of a listing page: direct URL, longest link text and the date printed beside it. Dated links come first. Very large pages skip the DOM. */
export function listingLinks(html: string, listingUrl: string, pattern?: RegExp): { href: string; text: string; date: string }[] {
  let raw: { href: string; text: string; date: string }[];
  if (html.length > 1_000_000) raw = Array.from(html.matchAll(/<a\b[^>]*?href="([^"]+)"[^>]*>([\s\S]{0,600}?)<\/a>/gi), m => ({ href: (m[1] ?? "").replace(/&amp;/g, "&"), text: (m[2] ?? "").replace(/<[^>]+>/g, " "), date: "" }));
  else raw = Array.from(parseHTML(html).document.querySelectorAll("a[href]"), anchor => {
    let date = "";
    let block: Element | null = anchor.parentElement;
    for (let depth = 0; depth < 5 && block && !date; depth++, block = block.parentElement) {
      const around = block.textContent ?? "";
      if (around.length > 1500 || /^(?:BODY|HTML)$/i.test(block.tagName)) break;
      date = textDate(around);
    }
    return { href: anchor.getAttribute("href") ?? "", text: anchor.textContent ?? "", date };
  });
  const found = new Map<string, { text: string; date: string }>();
  for (const link of raw) {
    let target: URL;
    try { target = new URL(link.href, listingUrl); } catch { continue; }
    target.hash = "";
    const url = target.href;
    if (url === listingUrl || !officialUrl(url) || !(pattern ? pattern.test(url) : GENERIC_ARTICLE.test(target.pathname))) continue;
    const text = link.text.replace(/\s+/g, " ").trim();
    const known = found.get(url);
    found.set(url, { text: known && known.text.length >= text.length ? known.text : text, date: known?.date || link.date });
  }
  return Array.from(found, ([href, value]) => ({ href, ...value })).sort((a, b) => Number(!!b.date) - Number(!!a.date));
}

/** A Google News search feed limited to one official domain ("site:dominio [termo]"): returns that domain, else null. */
export function googleNewsDomain(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.hostname !== "news.google.com" || u.pathname !== "/rss/search") return null;
    const domain = (u.searchParams.get("q") ?? "").match(/^site:([a-z0-9.-]+)(?:\s|$)/i)?.[1]?.toLowerCase();
    return domain && officialUrl(`https://${domain}/x`) ? domain : null;
  } catch { return null; }
}
/** A Google News article link kept as it is when its original address cannot be resolved. */
export const googleNewsArticle = (raw: string): boolean => {
  try { const u = new URL(raw); return u.protocol === "https:" && u.hostname === "news.google.com" && u.pathname.startsWith("/rss/articles/"); } catch { return false; }
};
/** True when the address belongs to the official domain (or one of its subdomains). */
export function onDomain(raw: string, domain: string): boolean {
  try { const host = new URL(raw).hostname.toLowerCase(); return host === domain || host.endsWith(`.${domain}`) || `www.${host}` === domain; } catch { return false; }
}
const googleItem = z.object({ title: z.coerce.string(), link: z.string(), pubDate: z.string().optional(), source: z.object({ "#text": z.coerce.string().optional(), "@url": z.string().optional() }).optional() });
/** Items of a Google News feed: title without the publisher suffix, Google link, date and the publisher's site. */
export function googleNewsEntries(xml: string) {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", processEntities: true, parseTagValue: false });
  const parsed = z.object({ rss: z.object({ channel: z.object({ item: z.unknown().optional() }) }) }).safeParse(parser.parse(xml));
  if (!parsed.success) return [];
  const items = parsed.data.rss.channel.item ?? [];
  return (Array.isArray(items) ? items : [items]).flatMap((raw: unknown) => {
    const r = googleItem.safeParse(raw);
    if (!r.success) return [];
    const publisher = r.data.source?.["#text"]?.trim() ?? "";
    let title = plainText(r.data.title);
    if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -publisher.length - 3).trim();
    return [{ title, link: r.data.link.trim(), published_at: r.data.pubDate ?? "", publisherUrl: r.data.source?.["@url"] ?? "" }];
  });
}
/** Service screens (login, invoice lookup, validators) that Google indexes beside the news of an official site. */
export function googleNewsNoise(title: string, url?: string | null): boolean {
  if (title.trim().split(/\s+/).length < 4 || /\blogin\b|^consultas?\b|^valida[cç][aã]o\b|documento auxiliar|\bdanfe\b|organograma|^nota fiscal (?:de consumidor|eletr[oô]nica)\b/i.test(title.trim())) return true;
  if (!url) return false;
  try { const u = new URL(url); return /^(?:nfce|nfe|sat|online)\./i.test(u.hostname) || /\.aspx?$/i.test(u.pathname); } catch { return true; }
}
