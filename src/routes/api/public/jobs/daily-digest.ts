import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/daily-digest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { isDigestDue } = await import("@/lib/radar");
        const { loadPrefs, runDigest } = await import("@/lib/radar.server");
        const prefs = await loadPrefs();
        if (!isDigestDue(prefs.send_time, new Date(), prefs.last_sent_on, prefs.active)) {
          return Response.json({ sent: false, reason: "not_due" });
        }
        const r = await runDigest("daily");
        return Response.json({ sent: r.status === "enviado", status: r.status, items: r.itemCount });
      },
    },
  },
});
