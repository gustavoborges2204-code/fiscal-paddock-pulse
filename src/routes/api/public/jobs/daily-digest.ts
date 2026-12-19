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
          const { startJobRun } = await import("@/lib/jobs.server");
          const finish = await startJobRun("daily-digest");
          try {
            const { digestState } = await import("@/lib/radar");
            const { countDailyFailures, loadPrefs, runDigest } = await import("@/lib/radar.server");
            const now = new Date();
            const prefs = await loadPrefs();
            const failures = await countDailyFailures(now);
            const state = digestState(prefs.send_time, now, prefs.last_sent_on, prefs.active, failures);
            if (state !== "due") {
              const out = { sent: false, reason: state, failures, send_time: prefs.send_time, last_sent_on: prefs.last_sent_on };
              await finish(state === "exhausted" ? "falha_definitiva" : "ignorado", out);
              return out;
            }
            const r = await runDigest("daily", now);
            const out = { sent: r.status === "enviado", status: r.status, items: r.itemCount, attempt: failures + 1, detail: r.detail, fallback: r.fallback, engine: r.engine };
            await finish(r.status, out);
            return out;
          } catch (e) {
            await finish("erro", { error: e instanceof Error ? e.message : String(e) });
            throw e;
          }
        };
        // Even the due check runs after the reply, so a slow cold start cannot get the call cancelled.
        if (await runInBackground(work, request)) return Response.json({ accepted: true }, { status: 202 });
        return Response.json(await work());
      },
    },
  },
});
