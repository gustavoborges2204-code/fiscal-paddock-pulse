import { describe, expect, it } from "vitest";
import { renderDigestHtml, renderRecipientDigest } from "@/lib/digest-email";
import { newsImpact, sectionsForRecipient, type NewsItem, type Preferences, type RaceEvent } from "@/lib/radar";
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

describe("sections by recipient", () => {
  const race: RaceEvent = { id: "race-1", series: "Stock Car", title: "Stock Car — Corrida em Interlagos", modality: "real", starts_at: "2026-12-06T16:00:00Z", duration_minutes: 120, channel: "YouTube · Stock Car", stream_url: "https://www.youtube.com/watch?v=corrida123" };
  const prefs: Preferences = {
    states: ["BR"], categories: ["tributario"], send_time: "07:00", daily_limit: 5, active: true,
    emails: ["gustavoborges2204@gmail.com", "fiscal@a2f.ind.br"],
    recipient_sections: { "gustavoborges2204@gmail.com": ["tributario", "automobilismo"], "fiscal@a2f.ind.br": ["tributario"] },
  };
  const now = new Date("2026-12-06T12:00:00Z");

  it("uses the requested defaults and keeps other recipients fiscal-only", () => {
    expect(sectionsForRecipient(prefs, "gustavoborges2204@gmail.com")).toEqual(["tributario", "automobilismo"]);
    expect(sectionsForRecipient(prefs, "fiscal@a2f.ind.br")).toEqual(["tributario"]);
    expect(sectionsForRecipient(prefs, "outro@example.com")).toEqual(["tributario"]);
  });

  it("gives Gustavo both sections and fiscal@a2f.ind.br only fiscal news", () => {
    const owner = renderRecipientDigest([item()], [race], "Resumo fiscal.", now, prefs, "gustavoborges2204@gmail.com");
    const fiscal = renderRecipientDigest([item()], [race], "Resumo fiscal.", now, prefs, "fiscal@a2f.ind.br");
    expect(owner).toContain("PRÓXIMAS TRANSMISSÕES");
    expect(owner).toContain("Stock Car — Corrida em Interlagos");
    expect(owner).toContain("Receita publica instrução normativa");
    expect(fiscal).toContain("Receita publica instrução normativa");
    expect(fiscal).not.toContain("PRÓXIMAS TRANSMISSÕES");
    expect(fiscal).not.toContain("Stock Car — Corrida em Interlagos");
  });

  it("omits fiscal content for an Automobilismo-only recipient", () => {
    const racingPrefs = { ...prefs, recipient_sections: { "fiscal@a2f.ind.br": ["automobilismo"] as ("tributario" | "automobilismo")[] } };
    const html = renderRecipientDigest([item()], [race], "Resumo fiscal.", now, racingPrefs, "fiscal@a2f.ind.br");
    expect(html).toContain("Stock Car — Corrida em Interlagos");
    expect(html).not.toContain("RESUMO DO DIA");
    expect(html).not.toContain("Receita publica instrução normativa");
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
  it("labels the São Paulo, Rio de Janeiro and Bahia pages with the correct state", () => {
    for (const state of ["SP", "RJ", "BA"]) {
      const source = OFFICIAL_PAGES.find(page => page.name === `SEFAZ/${state}`);
      expect(source?.state).toBe(state);
      expect(source?.kind).toBe("Página");
    }
  });
});
