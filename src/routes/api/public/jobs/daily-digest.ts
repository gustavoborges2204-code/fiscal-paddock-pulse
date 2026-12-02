import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/daily-digest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { runInBackground } = await import("@/lib/background.server");
        const work = async () => {
          const { isDigestDue } = await import("@/lib/radar");
          const { loadPrefs, runDigest } = await import("@/lib/radar.server");
          const prefs = await loadPrefs();
          if (!isDigestDue(prefs.send_time, new Date(), prefs.last_sent_on, prefs.active)) return { sent: false, reason: "not_due" };
          const r = await runDigest("daily");
          console.log("daily-digest done", r.status);
          return { sent: r.status === "enviado", status: r.status, items: r.itemCount };
        };
        // Even the due check runs after the reply, so a slow cold start cannot get the call cancelled.
        if (runInBackground(work)) return Response.json({ accepted: true }, { status: 202 });
        return Response.json(await work());
      },
    },
  },
});
