import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/collect-races")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { runInBackground } = await import("@/lib/background.server");
        const work = async () => {
          const { collectRaces } = await import("@/lib/paddock.server");
          const { collectNews } = await import("@/lib/news.server");
          const { startJobRun } = await import("@/lib/jobs.server");
          const finish = await startJobRun("collect");
          const [races, news] = await Promise.allSettled([collectRaces(), collectNews()]);
          const detail = { races: races.status === "fulfilled" ? races.value : String(races.reason), news: news.status === "fulfilled" ? news.value : String(news.reason) };
          await finish(races.status === "fulfilled" && news.status === "fulfilled" ? "ok" : "erro", detail);
          return { races, news };
        };
        // Searches + AI take far longer than the scheduler waits; answer at once.
        if (runInBackground(work)) return Response.json({ accepted: true }, { status: 202 });
        return Response.json(await work());
      },
    },
  },
});
