import { describe, expect, it } from "vitest";
import { runInBackground, withRequestCtx } from "@/lib/background.server";

describe("background completion", () => {
  it("uses the nested Worker waitUntil context so a stage can finish after the cron reply", async () => {
    let pending: Promise<unknown> | undefined;
    let finished = false;
    const accepted = await withRequestCtx({ context: { waitUntil: (promise: Promise<unknown>) => { pending = promise; } } }, () =>
      runInBackground(async () => { await Promise.resolve(); finished = true; }),
    );
    expect(accepted).toBe(true);
    expect(pending).toBeDefined();
    await pending;
    expect(finished).toBe(true);
  });
});
