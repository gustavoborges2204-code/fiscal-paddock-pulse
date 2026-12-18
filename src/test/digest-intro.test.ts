import { afterEach, describe, expect, it, vi } from "vitest";
import { writeIntro } from "@/lib/radar.server";
import type { NewsItem } from "@/lib/radar";

const item: NewsItem = {
  id: "1", title: "Receita publica nova obrigação fiscal", summary: "A nova regra tributária estabelece prazo para os contribuintes.", bullets: [],
  source: "Receita Federal", url: "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/norma", state: "BR",
  category: "tributario", tax: null, section: "", read_minutes: 1, published_at: "2026-12-16T10:00:00Z",
};

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("daily introduction AI", () => {
  it("uses NVIDIA first and preserves Gemini quota for the daily search", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test");
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(url);
      return Response.json({ choices: [{ message: { content: "Comece pela nova obrigação fiscal da Receita." } }] });
    }));
    const result = await writeIntro([item]);
    expect(calls).toEqual(["https://integrate.api.nvidia.com/v1/chat/completions"]);
    expect(result).toEqual({ text: "Comece pela nova obrigação fiscal da Receita.", engine: "NVIDIA" });
  });

  it("uses Gemini as reserve when NVIDIA fails and automatic text when both fail", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test");
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes("nvidia")) return new Response("indisponível", { status: 500 });
      return Response.json({ candidates: [{ content: { parts: [{ text: "Resumo de reserva do Gemini." }] } }] });
    }));
    const result = await writeIntro([item]);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain("/models/gemini-3.8-flash:generateContent");
    expect(result).toEqual({ text: "Resumo de reserva do Gemini.", engine: "Gemini (reserva)" });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("indisponível", { status: 500 })));
    const fallback = await writeIntro([item]);
    expect(fallback.text).toContain("Hoje são 1 destaques");
    expect(fallback.engine).toContain("resumo automático");
  });
});
