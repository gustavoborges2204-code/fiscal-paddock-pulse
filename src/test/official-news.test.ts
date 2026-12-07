import { describe, expect, it } from "vitest";
import { plainText, feedEntries, articleDetails, officialUrl } from "@/lib/official-news";
describe("official news reading", () => {
  it("keeps the official abstract, not its double-encoded markup", () => {
    expect(plainText('&amp;lt;p&amp;gt;ICMS: nova regra.&amp;lt;/p&amp;gt;')).toBe("ICMS: nova regra.");
  });
  it("reads RSS publication date and agency summary", () => {
    const items = feedEntries('<rss><channel><item><title>Receita</title><link>https://www.gov.br/receitafederal/noticia</link><description>&lt;p&gt;Prazo oficial.&lt;/p&gt;</description><pubDate>Thu, 03 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>');
    expect(items[0]?.summary).toBe("Prazo oficial.");
    expect(items[0]?.published_at).toBe("Thu, 03 Dec 2026 12:00:00 GMT");
  });
  it("never substitutes a modification date for publication", () => {
    expect(articleDetails('<html><head><meta property="article:modified_time" content="2026-12-03" /></head><body><h1>Norma</h1></body></html>').published_at).toBe("");
  });
  it("does not fetch private or nonofficial destinations", () => {
    expect(officialUrl("http://127.0.0.1/private")).toBe(false);
    expect(officialUrl("https://www.gov.br.evil.example/noticias")).toBe(false);
    expect(officialUrl("https://www.gov.br/receitafederal/noticias")).toBe(true);
    expect(officialUrl("https://cfc.org.br/noticias")).toBe(true);
    expect(officialUrl("https://www.cpc.org.br/CPC")).toBe(true);
    expect(officialUrl("https://cfc.org.br.evil.example/noticias")).toBe(false);
  });
});
