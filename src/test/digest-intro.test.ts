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
  it("uses the current Gemini model and NVIDIA when Gemini rejects the model", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test");
    vi.stubEnv("NVIDIA_API_KEY", "nvidia-test");
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes("googleapis")) return new Response('{"error":{"message":"Model not found"}}', { status: 404 });
      return Response.json({ choices: [{ message: { content: "Comece pela nova obrigação fiscal da Receita." } }] });
    }));
    const result = await writeIntro([item]);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("/models/gemini-3.8-flash:generateContent");
    expect(calls[1]).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(result).toEqual({ text: "Comece pela nova obrigação fiscal da Receita.", engine: "NVIDIA (reserva)" });
  });
});
