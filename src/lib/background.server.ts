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
export async function runInBackground(task: () => Promise<unknown>, request?: Request): Promise<boolean> {
  let wait: ((promise: Promise<unknown>) => void) | undefined;
  try {
    // The runtime-owned function keeps working even when the hosting wrapper's context is lost.
    const workerModule = "cloudflare:workers";
    const worker = await import(/* @vite-ignore */ workerModule) as typeof import("cloudflare:workers");
    if (typeof worker.waitUntil === "function") wait = worker.waitUntil;
  } catch { /* not a Worker runtime */ }
  if (!wait) {
    // The server wrapper attaches the Worker's waitUntil to the incoming request.
    const attached = (request as { waitUntil?: unknown } | undefined)?.waitUntil;
    if (typeof attached === "function") wait = promise => (attached as (p: Promise<unknown>) => void).call(request, promise);
  }
  if (!wait) {
    const ctx = requestCtx.getStore();
    wait = ctx ? promise => ctx.waitUntil(promise) : undefined;
  }
  if (!wait) { console.warn("Background: no waitUntil available; running inline"); return false; }
  wait(task().catch((e) => console.error("Background task failed", e)));
  return true;
}
