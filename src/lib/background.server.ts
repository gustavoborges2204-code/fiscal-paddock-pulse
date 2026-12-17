import { AsyncLocalStorage } from "node:async_hooks";

type WaitUntilCtx = { waitUntil: (p: Promise<unknown>) => void };
export const requestCtx = new AsyncLocalStorage<WaitUntilCtx | undefined>();

function asCtx(ctx: unknown): WaitUntilCtx | undefined {
  if (ctx && typeof (ctx as WaitUntilCtx).waitUntil === "function") return ctx as WaitUntilCtx;
  const nested = ctx && typeof ctx === "object" && "context" in ctx ? (ctx as { context?: unknown }).context : undefined;
  return nested && typeof (nested as WaitUntilCtx).waitUntil === "function" ? nested as WaitUntilCtx : undefined;
}

export function withRequestCtx<T>(ctx: unknown, fn: () => T): T {
  return requestCtx.run(asCtx(ctx), fn);
}

/**
 * Keeps work running after the response is sent (Worker waitUntil), so a caller that hangs up
 * early cannot cancel it. Returns false when the runtime has no waitUntil; the caller then awaits.
 */
export function runInBackground(task: () => Promise<unknown>): boolean {
  const ctx = requestCtx.getStore();
  if (!ctx) return false;
  ctx.waitUntil(task().catch((e) => console.error("Background task failed", e)));
  return true;
}
