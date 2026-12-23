import { describe, expect, it } from "vitest";
import { plainText, cleanSummary, feedEntries, articleDetails, officialUrl, googleNewsNoise, googleNewsDomain } from "@/lib/official-news";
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

describe("state page reading", () => {
  it("reads Brazilian dates written in text", async () => {
    const { textDate } = await import("@/lib/official-news");
    expect(textDate("Publicação: 17/12/2026 - 11h08")).toBe("2026-12-17T11:08:00-03:00");
    expect(textDate("Manaus, 4 de dezembro de 2026")).toBe("2026-12-04T00:00:00-03:00");
    expect(textDate("sem data, art. 12 do Decreto 45/99")).toBe("");
  });

  it("keeps the direct link, the full link text and the date printed beside each listed news item", async () => {
    const { listingLinks } = await import("@/lib/official-news");
    const html = `<html><body><nav><a href="/local-e-horario-de-atendimento">Atendimento</a></nav>
      <div class="noticia"><a href="/vrte-tera-novo-valor-em-2027"><img></a><h4><a href="/vrte-tera-novo-valor-em-2027">VRTE terá novo valor em 2027</a></h4> <span>17/12/2026 11h11</span></div></body></html>`;
    const links = listingLinks(html, "https://sefaz.es.gov.br/Noticias", /sefaz\.es\.gov\.br\/[a-z0-9]+(?:-[a-z0-9]+){3,}\/?$/);
    expect(links[0]).toEqual({ href: "https://sefaz.es.gov.br/vrte-tera-novo-valor-em-2027", text: "VRTE terá novo valor em 2027", date: "2026-12-17T11:11:00-03:00" });
    expect(links.filter(link => link.href.endsWith("2027"))).toHaveLength(1);
  });

  it("uses the shared article title when the first heading is the site name", async () => {
    const { articleDetails } = await import("@/lib/official-news");
    const page = articleDetails(`<html><head><meta property="og:title" content="Decreto isenta de ICMS o biogás no Paraná"></head><body><h1>SECRETARIA DA FAZENDA</h1><main><p>Publicado em 17/12/2026</p></main></body></html>`);
    expect(page.title).toBe("Decreto isenta de ICMS o biogás no Paraná");
    expect(page.published_at).toBe("2026-12-17T00:00:00-03:00");
  });

  it("accepts feed dates in Brazilian format and upgrades links to https", async () => {
    const { feedEntries } = await import("@/lib/official-news");
    const [entry] = feedEntries(`<?xml version="1.0"?><rss><channel><item><title>ICMS: novo prazo</title><link>http://www.ba.gov.br/comunicacao/noticias/1</link><description>Texto</description><pubDate>Sáb, 19/12/2026 - 10:42</pubDate></item></channel></rss>`);
    expect(entry).toMatchObject({ url: "https://www.ba.gov.br/comunicacao/noticias/1", published_at: "2026-12-19T10:42:00-03:00" });
  });
});

describe("Google News by official domain", () => {
  it("accepts only searches limited to an official domain", () => {
    expect(googleNewsDomain("https://news.google.com/rss/search?q=site:fazenda.rj.gov.br+when:7d&hl=pt-BR&gl=BR&ceid=BR:pt-419")).toBe("fazenda.rj.gov.br");
    expect(googleNewsDomain("https://news.google.com/rss/search?q=site:to.gov.br+sefaz+when:7d")).toBe("to.gov.br");
    expect(googleNewsDomain("https://news.google.com/rss/search?q=site:jornal.example.com+ICMS")).toBeNull();
    expect(googleNewsDomain("https://news.google.com/rss/search?q=ICMS")).toBeNull();
  });
  it("drops service screens and keeps real news", () => {
    expect(googleNewsNoise("Consulta Nota Fiscal", "https://nfe.sefaz.ce.gov.br/pages/consultaNota.jsf")).toBe(true);
    expect(googleNewsNoise("Login no Solicitação Tributária")).toBe(true);
    expect(googleNewsNoise("Validação de Certidão de Inexistência de Inscrição", "https://online.sefaz.am.gov.br/Certidoes/VlCertidao.asp")).toBe(true);
    expect(googleNewsNoise("Governo de Rondônia prorroga prazo de adesão ao Refaz ICMS", "https://www.sefin.ro.gov.br/conteudo.jsp?idConteudo=4965")).toBe(false);
  });
});
