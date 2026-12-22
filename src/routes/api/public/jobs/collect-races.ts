import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { z } from "zod";

export const Route = createFileRoute("/api/public/jobs/collect-races")({
  server: { handlers: { POST: async ({ request }) => {
    const authFailure = await authenticateCronRequest(request);
    if (authFailure) return authFailure;
    const input = z.object({ stage: z.enum(["rss", "pages", "states", "gemini", "youtube", "tomada"]).default("rss"), slot: z.number().int().min(0).max(12).default(0) }).safeParse(await request.json().catch(() => ({})));
    if (!input.success) return Response.json({ error: "Etapa inválida" }, { status: 400 });
    const { stage, slot } = input.data;
    const { runInBackground } = await import("@/lib/background.server");
    const work = async () => {
      if (stage === "youtube" || stage === "tomada") {
        const { collectRaces } = await import("@/lib/paddock.server");
        return collectRaces(new Date(), stage);
      }
      const { collectNews } = await import("@/lib/news.server");
      const { startJobRun } = await import("@/lib/jobs.server");
      const finish = await startJobRun("collect");
      try {
        const news = await collectNews(new Date(), 22_000, false, stage, slot, news => finish.progress({ stage, slot, news }));
        await finish(news.failed ? "erro" : "ok", { stage, slot, news });
        return news;
      } catch (e) {
        await finish("erro", { stage, slot, news: { errors: [e instanceof Error ? e.message : String(e)] } });
        throw e;
      }
    };
    if (await runInBackground(work, request)) return Response.json({ accepted: true, stage, slot }, { status: 202 });
    return Response.json(await work());
  } } },
});
