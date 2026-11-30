import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/collect-races")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { collectRaces } = await import("@/lib/paddock.server");
        const { collectNews } = await import("@/lib/news.server");
        const [races, news] = await Promise.all([collectRaces(), collectNews()]);
        return Response.json({ races, news });
      },
    },
  },
});
