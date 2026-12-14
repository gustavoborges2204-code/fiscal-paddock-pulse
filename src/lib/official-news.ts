import { parseHTML } from "linkedom";
import { XMLParser } from "fast-xml-parser";
import { z } from "zod";

export const officialUrl = (raw: string): boolean => {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password && (!u.port || u.port === "443") &&
      /(^|\.)(gov\.br|leg\.br|ebc\.com\.br|cfc\.org\.br|cpc\.org\.br|ifrs\.org|tributosemacucar\.com\.br)$/.test(u.hostname) && u.pathname.length > 1;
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
    return [{ title: plainText(item.title), url: item.link, summary: plainText(item.description ?? ""), published_at: item["dc:date"] ?? item.pubDate ?? "" }];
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

/** Publication date comes from the article, never the generated answer or a modification timestamp. */
export function articleDetails(html: string) {
  const { document } = parseHTML(html);
  let published_at = document.querySelector('meta[property="article:published_time"],meta[name="date"],meta[name="DC.date.issued"]')?.getAttribute("content") ??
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
  const title = plainText(document.querySelector("h1,.headline h3")?.textContent ?? document.querySelector('meta[property="og:title"]')?.getAttribute("content") ?? "");
  let summary = document.querySelector('meta[name="description"],meta[property="og:description"]')?.getAttribute("content") ?? "";
  if (/site oficial|portal oficial/i.test(summary)) summary = "";
  if (summary.trim().length < 40) summary = document.querySelector("#conteudo i p")?.textContent ?? "";
  if (summary.trim().length < 40) summary = Array.from(document.querySelectorAll("article p,#parent-fieldname-text p,.texto-dou p,.conteudo p,main p")).map((p) => p.textContent ?? "").find((p) => p.trim().length > 80) ?? "";
  const links = Array.from(document.querySelectorAll("a[href]")).map((a) => ({ href: a.getAttribute("href") ?? "", text: (a.textContent ?? "").trim() }));
  return { title, summary: plainText(summary), published_at, links };
}
