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
          const [races, news] = await Promise.allSettled([collectRaces(), collectNews()]);
          console.log("collect-races done", JSON.stringify({ races, news }).slice(0, 800));
          return { races, news };
        };
        // Firecrawl + Gemini take far longer than the scheduler waits; answer at once.
        if (runInBackground(work)) return Response.json({ accepted: true }, { status: 202 });
        return Response.json(await work());
      },
    },
  },
});
