import { afterEach, describe, expect, it, vi } from "vitest";
import { refineNewsWithAi } from "@/lib/news-ai.server";

const general = { title: "Câmbio e aeroportos", summary: "Notícia geral sem relação com obrigações fiscais ou contábeis.", source: "Agência Brasil", url: "https://agenciabrasil.ebc.com.br/economia/noticia" };
const official = { title: "Comunicado institucional", summary: "Comunicado oficial com informações institucionais para os contribuintes.", source: "CONFAZ", url: "https://www.confaz.fazenda.gov.br/comunicado" };

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("AI relevance fallback", () => {
  it("uses NVIDIA first and discards only low-scored general news", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test");
    const request = vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify({ items: [{ id: 0, relevance: 2, summary: "Assunto geral." }] }) } }] }));
    vi.stubGlobal("fetch", request);
    const result = await refineNewsWithAi([general, official], 15000);
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.gemini).toBe("não consultado");
    expect(result.nvidia).toContain("concluídos");
    expect(result.discarded).toEqual([general]);
    expect(result.kept).toEqual([official]);
  });

  it("uses Gemini as reserve when NVIDIA fails", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("nvidia")) return new Response("quota", { status: 429 });
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ items: [{ id: 0, relevance: 8, summary: "Resumo fiscal com mais de quarenta caracteres para ser aceito." }] }) }] } }] });
    }));
    const result = await refineNewsWithAi([general], 15000);
    expect(result.nvidia).toContain("NVIDIA [429]");
    expect(result.gemini).toContain("concluídos");
    expect(result.kept[0]?.summary).toContain("Resumo fiscal");
  });

  it("assesses every eligible row in batches of twenty", async () => {
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test");
    const rows = Array.from({ length: 21 }, (_, index) => ({ ...general, url: `${general.url}-${index}` }));
    let call = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      const start = call++ * 20;
      const items = Array.from({ length: Math.min(20, 21 - start) }, (_, index) => ({ id: start + index, relevance: 8, summary: "Resumo fiscal com mais de quarenta caracteres para ser aceito." }));
      return Response.json({ choices: [{ message: { content: JSON.stringify({ items }) } }] });
    }));
    const result = await refineNewsWithAi(rows, 15000);
    expect(result.nvidia).toContain("21 avaliados");
    expect(result.kept).toHaveLength(21);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps keyword-filtered rows when both providers fail", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("indisponível", { status: 500 })));
    const result = await refineNewsWithAi([general], 15000);
    expect(result.kept).toEqual([general]);
    expect(result.discarded).toEqual([]);
    expect(result.nvidia).toContain("NVIDIA [500]");
    expect(result.gemini).toContain("Gemini [500]");
  });
});
