import { describe, expect, it } from "vitest";
import { plainText, cleanSummary, feedEntries, articleDetails, officialUrl } from "@/lib/official-news";
describe("official news reading", () => {
  it("keeps the official abstract, not its double-encoded markup", () => {
    expect(plainText('&amp;lt;p&amp;gt;ICMS: nova regra.&amp;lt;/p&amp;gt;')).toBe("ICMS: nova regra.");
  });
  it("reads RSS publication date and agency summary", () => {
    const items = feedEntries('<rss><channel><item><title>Receita</title><link>https://www.gov.br/receitafederal/noticia</link><description>&lt;p&gt;Prazo oficial.&lt;/p&gt;</description><pubDate>Thu, 03 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>');
    expect(items[0]?.summary).toBe("Prazo oficial.");
    expect(items[0]?.published_at).toBe("Thu, 03 Dec 2026 12:00:00 GMT");
  });
  it("removes source navigation and cuts at the last complete sentence", () => {
    expect(cleanSummary("A Receita publicou a regra. O prazo começa amanhã. Continuar Lendo texto incompleto")).toBe("A Receita publicou a regra. O prazo começa amanhã.");
    expect(cleanSummary("Primeira frase completa. Notícias relacionadas: outra matéria")).toBe("Primeira frase completa.");
    expect(cleanSummary("Primeira frase completa. A segunda ficou pela metade")).toBe("Primeira frase completa.");
    expect(cleanSummary("No Simples há regra. Fora dele, a empresa…")).toBe("No Simples há regra.");
  });
  it("does not mistake dotted dates, decimals or legal abbreviations for sentence endings", () => {
    expect(cleanSummary("A Receita publicou a regra. O prazo termina em 31.12")).toBe("A Receita publicou a regra.");
    expect(cleanSummary("A Receita publicou a regra. A alíquota é 10.5")).toBe("A Receita publicou a regra.");
    expect(cleanSummary("A Receita publicou a regra. Consulte o art. 5º")).toBe("A Receita publicou a regra.");
    expect(cleanSummary("Uma frase completa. O prazo termina em 31.12", 25)).toBe("Uma frase completa.");
  });
  it("accepts the explicitly added Tributo sem Açúcar feed and direct articles", () => {
    expect(officialUrl("https://www.tributosemacucar.com.br/rss.xml")).toBe(true);
    expect(officialUrl("https://www.tributosemacucar.com.br/noticias/cbs-2027")).toBe(true);
    expect(officialUrl("https://tributosemacucar.com.br.evil.example/rss.xml")).toBe(false);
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
