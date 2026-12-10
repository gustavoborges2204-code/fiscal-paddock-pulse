import { describe, expect, it } from "vitest";
import { renderDigestHtml } from "@/lib/digest-email";
import { newsImpact, type NewsItem } from "@/lib/radar";
import { OFFICIAL_FEEDS, OFFICIAL_PAGES, officialPageBatch } from "@/lib/official-sources";
import { officialUrl } from "@/lib/official-news";

const item = (overrides: Partial<NewsItem> = {}): NewsItem => ({
  id: "1", title: "Receita publica instrução normativa com novo prazo", summary: "A regra cria obrigação e prevê multa para contribuintes.", bullets: [],
  source: "Receita Federal", url: "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/norma", state: "BR",
  category: "tributario", tax: null, section: "", read_minutes: 2, published_at: "2026-12-06T10:00:00Z", ...overrides,
});

describe("e-mail impact", () => {
  it("marks legal changes and deadlines as high impact", () => expect(newsImpact(item())).toBe("alto"));
  it("marks guidance as medium impact", () => expect(newsImpact(item({ title: "Receita esclarece dúvidas", summary: "Orientação sobre o serviço." }))).toBe("medio"));
  it("marks general institutional news as low impact", () => expect(newsImpact(item({ title: "Receita promove evento", summary: "Encontro aberto ao público." }))).toBe("baixo"));
});

describe("daily e-mail layout", () => {
  it("puts the day summary on top, an impact tag on the item and a link to the app", () => {
    const html = renderDigestHtml([item()], "Comece pela nova obrigação da Receita.", new Date("2026-12-06T12:00:00Z"));
    expect(html).toContain("RESUMO DO DIA");
    expect(html).toContain("Comece pela nova obrigação da Receita.");
    expect(html).toContain("Impacto alto");
    expect(html).toContain("https://fiscal-paddock-pulse.lovable.app/tributario?f=todos");
    expect(html.indexOf("RESUMO DO DIA")).toBeLessThan(html.indexOf("Impacto alto"));
  });
});

describe("fixed official sources", () => {
  it("keeps RSS and direct official pages without AI", () => {
    expect(OFFICIAL_FEEDS.length).toBeGreaterThanOrEqual(5);
    expect(OFFICIAL_PAGES.length).toBeGreaterThanOrEqual(13);
    expect(OFFICIAL_FEEDS.some(s => s.name === "Secretaria da Economia/GO")).toBe(true);
    expect(OFFICIAL_PAGES.some(s => /CFC|Receita Federal|Economia\/GO/.test(s.name))).toBe(false);
    for (const source of [...OFFICIAL_FEEDS, ...OFFICIAL_PAGES]) expect(officialUrl(source.url)).toBe(true);
  });
  it("visits every fixed listing page within four two-hour runs", () => {
    const start = new Date("2026-12-06T00:00:00Z").getTime();
    const names = [0, 1, 2, 3].flatMap((i) => officialPageBatch(new Date(start + i * 2 * 3600_000)).map((s) => s.name));
    expect(new Set(names).size).toBe(OFFICIAL_PAGES.length);
  });
  it("includes fixed accounting sources from CFC, CPC, DREI and IFRS", () => {
    const names = [...OFFICIAL_FEEDS, ...OFFICIAL_PAGES].map((s) => s.name);
    for (const name of ["Conselho Federal de Contabilidade", "Comitê de Pronunciamentos Contábeis", "DREI", "IFRS Foundation"]) expect(names).toContain(name);
  });
});
