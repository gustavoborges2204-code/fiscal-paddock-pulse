import { describe, expect, it } from "vitest";
import { groupHealthRuns, shortHealthMessage, type HealthRun } from "@/lib/health";

const run = (id: string, started_at: string, status = "ignorado", reason: unknown = "not_due"): HealthRun => ({
  id, job: "daily-digest", status, started_at, detail: { reason },
});

describe("health messages", () => {
  it("shortens current and historical Gemini quota JSON", () => {
    expect(shortHealthMessage('Gemini [429] · cota esgotada: {"error":{}}')).toBe("cota Gemini esgotada");
    expect(shortHealthMessage("Gemini [404] · modelo indisponível")).toBe("Gemini [404] · modelo indisponível");
  });
});

describe("health history grouping", () => {
  it("groups not-due checks by Brasília day and preserves sends and failures individually", () => {
    const rows = [
      run("a", "2026-12-14T11:00:00Z"), run("b", "2026-12-14T10:00:00Z"),
      run("sent", "2026-12-14T10:00:00Z", "enviado", null),
      run("error", "2026-12-14T09:00:00Z", "erro", null),
      run("c", "2026-12-13T11:00:00Z"),
    ];
    const grouped = groupHealthRuns(rows);
    expect(grouped).toHaveLength(4);
    expect(grouped[0]?.detail).toEqual({ reason: "not_due", groupedCount: 2 });
    expect(grouped.slice(1, 3).map(row => row.id)).toEqual(["sent", "error"]);
    expect(grouped[3]?.detail).toEqual({ reason: "not_due", groupedCount: 1 });
  });
});
