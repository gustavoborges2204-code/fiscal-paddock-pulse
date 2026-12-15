import { describe, expect, it } from "vitest";
import { googleCalendarUrl, isDigestDue, selectDigestItems, type NewsItem } from "@/lib/radar";

const item = (o: Partial<NewsItem>): NewsItem => ({
  id: Math.random().toString(), title: "ICMS — notícia tributária", summary: "", bullets: [], source: "x", url: null, state: "BR",
  category: "tributario", tax: null, section: "", read_minutes: 2, published_at: "2026-11-27T10:00:00Z", ...o,
});

describe("daily e-mail selection", () => {
  it("keeps only chosen states and themes, newest first, up to the daily limit", () => {
    const news = [
      item({ id: "a", state: "SP", published_at: "2026-11-27T09:00:00Z" }),
      item({ id: "b", state: "RJ" }),
      item({ id: "c", state: "BR", category: "economia" }),
      item({ id: "d", state: "BR", published_at: "2026-11-27T11:00:00Z" }),
      item({ id: "e", state: "SP", published_at: "2026-11-26T11:00:00Z" }),
    ];
    const out = selectDigestItems(news, { states: ["BR", "SP"], categories: ["tributario"], daily_limit: 2 });
    expect(out.map((n) => n.id)).toEqual(["d", "a"]);
  });

  it("puts the day's highest-impact news in the e-mail before newer low-impact items", () => {
    const news = [
      item({ id: "latest-low", source: "Receita Federal", title: "Receita promove evento", published_at: "2026-12-14T11:00:00Z" }),
      item({ id: "important", source: "Receita Federal", title: "Receita publica instrução normativa com novo prazo", published_at: "2026-12-14T09:00:00Z" }),
      item({ id: "guidance", source: "Receita Federal", title: "Receita esclarece dúvidas", published_at: "2026-12-14T10:00:00Z" }),
    ];
    const out = selectDigestWithFallback(news, { states: ["BR"], categories: ["tributario"], daily_limit: 2 }, new Date("2026-12-14T12:00:00Z"));
    expect(out.items.map(n => n.id)).toEqual(["important", "guidance"]);
  });
});

describe("send time", () => {
  const at = (iso: string) => new Date(iso);
  it("is due after the chosen Brasília time, once a day", () => {
    expect(isDigestDue("08:00", at("2026-11-27T11:00:00Z"), null, true)).toBe(true); // 08:00 BRT
    expect(isDigestDue("08:00", at("2026-11-27T10:59:00Z"), null, true)).toBe(false); // 07:59 BRT
    expect(isDigestDue("08:00", at("2026-11-27T12:00:00Z"), "2026-11-27", true)).toBe(false);
    expect(isDigestDue("08:00", at("2026-11-27T12:00:00Z"), null, false)).toBe(false);
  });
});

describe("Google Calendar link", () => {
  it("creates a TEMPLATE event with UTC dates, Brasília zone and the channel", () => {
    const url = new URL(googleCalendarUrl({ title: "Stock Car", starts_at: "2026-11-28T13:30:00-03:00", duration_minutes: 90, channel: "Band", stream_url: null }));
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("dates")).toBe("20261128T163000Z/20261128T180000Z");
    expect(url.searchParams.get("ctz")).toBe("America/Sao_Paulo");
    expect(url.searchParams.get("details")).toContain("Band");
  });
});

describe("broadcast collection window", () => {
  const now = new Date("2026-11-27T12:00:00Z");
  it("keeps lives from 3 h ago up to 14 days ahead", async () => {
    const { inCollectWindow } = await import("@/lib/radar");
    expect(inCollectWindow("2026-11-27T09:30:00Z", now)).toBe(true);
    expect(inCollectWindow("2026-11-27T08:30:00Z", now)).toBe(false);
    expect(inCollectWindow("2026-12-11T11:00:00Z", now)).toBe(true);
    expect(inCollectWindow("2026-12-12T13:00:00Z", now)).toBe(false);
  });
});

import { isWantedRace, MOTO1000_CHANNEL_ID } from "@/lib/radar";
describe("isWantedRace", () => {
  it("keeps races", () => expect(isWantedRace("Fórmula 1", "GP do Catar: Corrida")).toBe(true));
  it("keeps the CRAV TV Nascar Series circuit broadcast", () => expect(isWantedRace("CRAV TV", "🏁Auto Mecânica Parma Nascar Series - Vorc Series - Circuito de Jacarepagua T5/2026🔥🏁", { source: "youtube", channelId: "UCcravtv000000000000000" })).toBe(true));
  it("does not mistake a football cup for motorsport", () => expect(isWantedRace("Jovem Pan Esportes", "Copa do Brasil — Flamengo x Palmeiras ao vivo", { source: "youtube", channelId: "UCsports0000000000000000" })).toBe(false));
  it("drops free practice", () => expect(isWantedRace("Fórmula 1", "GP do Catar: Treino Livre 2")).toBe(false));
  it("drops qualifying", () => expect(isWantedRace("Grande Prêmio", "F1 NO CATAR: ASSISTA À CLASSIFICAÇÃO")).toBe(false));
  it("drops motorcycle racing", () => expect(isWantedRace("Moto2", "GP de Valência — Corrida")).toBe(false));
  it("keeps motorcycle races from the verified Moto1000 official channel", () => {
    expect(isWantedRace("Moto1000 GP", "Motovelocidade — Corrida", { source: "youtube", channelId: MOTO1000_CHANNEL_ID })).toBe(true);
  });
  it("rejects motorcycle racing from any other channel even when the title mentions Moto1000", () => {
    expect(isWantedRace("High Speed TV", "Moto1000 GP — Corrida", { source: "youtube", channelId: "UCope0uRUcNE-9nQhldi5hfA" })).toBe(false);
  });
  it("does not allow Moto1000 listings from Tomada de Tempo", () => {
    expect(isWantedRace("Moto1000 GP", "Corrida", { source: "tomadadetempo", channelId: MOTO1000_CHANNEL_ID })).toBe(false);
  });
  it("still excludes practice and qualifying from Moto1000", () => {
    const origin = { source: "youtube", channelId: MOTO1000_CHANNEL_ID };
    expect(isWantedRace("Moto1000 GP", "Treino livre", origin)).toBe(false);
    expect(isWantedRace("Moto1000 GP", "Classificação", origin)).toBe(false);
    expect(isWantedRace("Moto1000 GP", "2026 Goiânia | SUPERPOLE MOTO1000GP", origin)).toBe(false);
  });
  it("keeps podcasts out of the race grid", () => expect(isWantedRace("RaceTV", "Racha em Interlagos-Podcast #58")).toBe(false));
  it("only admits racing broadcasts from general sports channels", () => {
    const origin = { source: "youtube", channelId: "UCv-Nx8pSfG_LxbViMz14RWQ" };
    expect(isWantedRace("Jovem Pan Esportes", "F1 — GP de Abu Dhabi: Corrida", origin)).toBe(true);
    expect(isWantedRace("Jovem Pan Esportes", "Flamengo x Palmeiras — Futebol ao vivo", origin)).toBe(false);
  });
});

import { FISCAL_FILTERS, fiscalMatches, stateRotation, STATES, NATIONAL, groupConfazActs, isFiscalNews } from "@/lib/radar";
describe("Tributário filters", () => {
  it("offer every one of the 27 states plus Federal, Todos and Reforma", () => {
    const ids = FISCAL_FILTERS.map((f) => f.id);
    expect(ids).toContain("todos");
    expect(ids).toContain("reforma");
    expect(ids).toContain(NATIONAL);
    for (const s of STATES) expect(ids).toContain(s);
    expect(FISCAL_FILTERS.filter((f) => (STATES as readonly string[]).includes(f.id)).length).toBe(27);
  });

  it("keeps only fiscal news of the chosen state", () => {
    const ba = item({ state: "BA" });
    const sp = item({ state: "SP" });
    const fed = item({ state: "BR" });
    expect(fiscalMatches(ba, "BA")).toBe(true);
    expect(fiscalMatches(ba, "SP")).toBe(false);
    expect(fiscalMatches(sp, "todos")).toBe(true);
    expect(fiscalMatches(fed, "BR")).toBe(true);
  });

  it("keeps the reform under Reforma and drops other themes", () => {
    expect(fiscalMatches(item({ tax: "IBS" }), "reforma")).toBe(true);
    expect(fiscalMatches(item({ title: "Governo detalha a reforma do IBS" }), "reforma")).toBe(true);
    expect(fiscalMatches(item({ tax: "ICMS", title: "Alíquota cheia" }), "reforma")).toBe(false);
    expect(fiscalMatches(item({ category: "economia" }), "todos")).toBe(false);
  });
});

describe("fiscal relevance", () => {
  it("drops general economy even when the feed labels it as tributário", () => {
    expect(isFiscalNews(item({ source: "Agência Brasil", title: "Câmbio, bets e aeroportos movimentam o dia", summary: "O aplicativo da Caixa também foi atualizado." }))).toBe(false);
  });
  it("keeps tax, accounting and labour keywords", () => {
    expect(isFiscalNews(item({ title: "PIS e Cofins têm nova orientação" }))).toBe(true);
    expect(isFiscalNews(item({ category: "contabil", title: "CPC publica novo pronunciamento contábil" }))).toBe(true);
    expect(isFiscalNews(item({ category: "trabalhista", title: "eSocial e FGTS mudam obrigação" }))).toBe(true);
  });
  it("always keeps official fiscal sources", () => {
    expect(isFiscalNews(item({ source: "SEFAZ/PE", title: "Comunicado institucional", category: "economia" }))).toBe(true);
    expect(isFiscalNews(item({ source: "Conselho Federal de Contabilidade", title: "Evento institucional", category: "economia" }))).toBe(true);
  });
  it("also removes general economy from the daily briefing", () => {
    const out = selectDigestItems([
      item({ id: "general", source: "Agência Brasil", title: "Câmbio e aeroportos", summary: "Economia geral." }),
      item({ id: "tax", title: "Receita Federal publica novo prazo para SPED" }),
    ], { states: ["BR"], categories: ["tributario"], daily_limit: 5 });
    expect(out.map(n => n.id)).toEqual(["tax"]);
  });
});

describe("CONFAZ groups", () => {
  it("groups the same act type and day in numeric order with every link", () => {
    const grouped = groupConfazActs([
      item({ id: "156", source: "CONFAZ", title: "Protocolo ICMS 156/26", url: "https://www.confaz.fazenda.gov.br/156", published_at: "2026-12-14T12:00:00Z" }),
      item({ id: "129", source: "CONFAZ", title: "Protocolo ICMS 129/26", url: "https://www.confaz.fazenda.gov.br/129", published_at: "2026-12-14T10:00:00Z" }),
    ]);
    expect(grouped).toHaveLength(1);
    expect(grouped[0]?.title).toBe("CONFAZ publicou 2 Protocolos ICMS (129 a 156/26)");
    expect(grouped[0]?.acts?.map(act => act.id)).toEqual(["129", "156"]);
    expect(grouped[0]?.acts?.[0]?.url).toBe("https://www.confaz.fazenda.gov.br/129");
  });
  it("does not merge different act types or days", () => {
    const grouped = groupConfazActs([
      item({ id: "p", source: "CONFAZ", title: "Protocolo ICMS 129/26", published_at: "2026-12-14T10:00:00Z" }),
      item({ id: "c", source: "CONFAZ", title: "Convênio ICMS 130/26", published_at: "2026-12-14T10:00:00Z" }),
      item({ id: "next", source: "CONFAZ", title: "Protocolo ICMS 131/26", published_at: "2026-12-15T10:00:00Z" }),
    ]);
    expect(grouped).toHaveLength(3);
  });
});

describe("state coverage of the news collector", () => {
  it("searches 9 states per run and all 27 within three runs", () => {
    const t0 = new Date("2026-12-01T00:00:00Z").getTime();
    const runs = [0, 1, 2].map((i) => stateRotation(new Date(t0 + i * 2 * 3600_000)));
    for (const r of runs) expect(r.length).toBe(9);
    expect(new Set(runs.flat()).size).toBe(27);
    expect(runs.flat().filter((s) => (STATES as readonly string[]).includes(s)).length).toBe(27);
  });
});

import { digestState, selectDigestWithFallback } from "@/lib/radar";
describe("daily e-mail attempts", () => {
  const at = (s: string) => new Date(s);
  it("is due before 3 failures", () => expect(digestState("07:00", at("2026-12-03T10:01:00Z"), "2026-12-02", true, 2)).toBe("due"));
  it("stops after 3 failures in the day", () => expect(digestState("07:00", at("2026-12-03T12:01:00Z"), "2026-12-02", true, 3)).toBe("exhausted"));
  it("is not due once sent today", () => expect(digestState("07:00", at("2026-12-03T12:01:00Z"), "2026-12-03", true, 0)).toBe("not_due"));
});
describe("digest fallback", () => {
  it("uses the newest items in the chosen themes when nothing was published today", () => {
    const news = [item({ id: "old", state: "SP", published_at: "2026-11-20T10:00:00Z" }), item({ id: "new", state: "RJ", published_at: "2026-11-29T10:00:00Z" }), item({ id: "eco", state: "RJ", category: "economia", published_at: "2026-11-30T10:00:00Z" })];
    const r = selectDigestWithFallback(news, { states: ["SP", "RJ"], categories: ["tributario"], daily_limit: 5 }, new Date("2026-11-30T10:00:00Z"));
    expect(r.fallback).toBe(true);
    expect(r.items.map((n) => n.id)).toEqual(["new", "old"]);
  });
  it("keeps the normal selection when items match", () => {
    expect(selectDigestWithFallback([item({ id: "a" })], { states: ["BR"], categories: ["tributario"], daily_limit: 5 }, new Date("2026-11-27T12:00:00Z")).fallback).toBe(false);
  });
});
describe("race filter for shows", () => {
  it("drops programmes and recaps", () => {
    expect(isWantedRace("Stock Car", "Programa Stock Car na Pista #12")).toBe(false);
    expect(isWantedRace("Copa Truck", "Melhores momentos da etapa de Goiânia")).toBe(false);
    expect(isWantedRace("Stock Car", "Corrida 2 - Interlagos AO VIVO")).toBe(true);
  });
});

describe("strict race eligibility", () => {
  it("requires a positive racing session in every title", () => {
    expect(isWantedRace("Stock Car", "AO VIVO — Entrega de prêmios")).toBe(false);
    expect(isWantedRace("RaceTV", "Futebol ao vivo")).toBe(false);
    expect(isWantedRace("RaceTV", "Stock Car — Etapa Interlagos ao vivo")).toBe(true);
  });
});
describe("digest geographic fallback", () => {
  it("does not send a different state's news when no matching highlight exists", () => {
    const r = selectDigestWithFallback([item({ state: "SP" })], { states: ["AC"], categories: ["tributario"], daily_limit: 5 }, new Date("2026-11-27T12:00:00Z"));
    expect(r.items).toHaveLength(0);
  });
});
