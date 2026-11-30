import { describe, expect, it } from "vitest";
import { googleCalendarUrl, isDigestDue, selectDigestItems, type NewsItem } from "@/lib/radar";

const item = (o: Partial<NewsItem>): NewsItem => ({
  id: Math.random().toString(), title: "t", summary: "", bullets: [], source: "x", url: null, state: "BR",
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

import { isWantedRace } from "@/lib/radar";
describe("isWantedRace", () => {
  it("keeps races", () => expect(isWantedRace("Fórmula 1", "GP do Catar: Corrida")).toBe(true));
  it("drops free practice", () => expect(isWantedRace("Fórmula 1", "GP do Catar: Treino Livre 2")).toBe(false));
  it("drops qualifying", () => expect(isWantedRace("Grande Prêmio", "F1 NO CATAR: ASSISTA À CLASSIFICAÇÃO")).toBe(false));
  it("drops motorcycle racing", () => expect(isWantedRace("Moto2", "GP de Valência — Corrida")).toBe(false));
});
