import { brtParts } from "./radar";

export function shortHealthMessage(message: string): string {
  return message.includes("Gemini [429]") ? "cota Gemini esgotada" : message;
}

export type HealthRun = {
  id: string;
  job: string;
  status: string;
  started_at: string;
  detail: unknown;
};

/** Collapses only hourly not-due checks; sends, errors and interruptions remain individual. */
export function groupHealthRuns(runs: HealthRun[]): HealthRun[] {
  const grouped: HealthRun[] = [];
  const byDay = new Map<string, HealthRun>();
  for (const run of runs) {
    const detail = run.detail && typeof run.detail === "object" && !Array.isArray(run.detail) ? run.detail as Record<string, unknown> : {};
    if (run.job !== "daily-digest" || run.status !== "ignorado" || detail["reason"] !== "not_due") {
      grouped.push(run);
      continue;
    }
    const day = brtParts(new Date(run.started_at)).date;
    const existing = byDay.get(day);
    if (existing) {
      const current = existing.detail as Record<string, unknown>;
      existing.detail = { ...current, groupedCount: Number(current["groupedCount"] ?? 1) + 1 };
      continue;
    }
    const summary = { ...run, id: `not-due-${day}`, detail: { reason: "not_due", groupedCount: 1 } };
    byDay.set(day, summary);
    grouped.push(summary);
  }
  return grouped;
}
