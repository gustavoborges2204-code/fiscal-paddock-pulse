export const SOURCE_TIMEOUT_MS = 15_000;
export const STALE_RUN_MS = 10 * 60_000;
export const PAGE_GROUP_SIZE = 4;
/** New items kept per Google News source in one run (each costs two extra requests). */
export const GOOGLE_ITEMS_PER_SOURCE = 3;
export const GEMINI_NEWS_MODEL = 'gemini-3.8-flash';
export const SOURCE_PAUSE_HOURS = 6;
const SOURCE_REFUSAL_STATUSES = new Set([401, 403, 429, 526]);
export function sourceRefusalPause(status: number | undefined, now: Date): string | null {
  return status !== undefined && SOURCE_REFUSAL_STATUSES.has(status)
    ? new Date(now.getTime() + SOURCE_PAUSE_HOURS * 3600_000).toISOString() : null;
}
export function pageGroup<T>(sources: T[], now: Date, slot = 0, slots = 4): T[] {
  const batches = Math.ceil(sources.length / PAGE_GROUP_SIZE);
  if (!batches) return [];
  const cycle = Math.floor(now.getTime() / (2 * 3600_000));
  const index = (cycle * slots + slot) % Math.max(batches, slots);
  return sources.slice(index * PAGE_GROUP_SIZE, (index + 1) * PAGE_GROUP_SIZE);
}
export function googleFailure(status: number, body: string, key = '') {
  const safe = key ? body.split(key).join('[chave ocultada]') : body;
  const kind = /API_KEY_INVALID|API key not valid|invalid api key|ACCESS_TOKEN_TYPE_UNSUPPORTED|UNAUTHENTICATED/i.test(safe) || status === 401
    ? 'chave inválida' : status === 429 ? 'cota esgotada' : status === 400 ? 'erro na requisição' : status === 404 ? 'modelo indisponível' : 'pedido recusado';
  return { kind, message: status === 429 ? 'cota Gemini esgotada' : `Gemini [${status}] · ${kind}: ${safe}` };
}
export function chunks<T>(values: T[], size = 50): T[][] {
  return Array.from({ length: Math.ceil(values.length / size) }, (_, i) => values.slice(i * size, (i + 1) * size));
}

export function hasTwoCollectionFailures(statuses: string[]): boolean {
  return statuses.length >= 2 && statuses.slice(0, 2).every(status => status === 'erro' || status === 'interrompido');
}

export function collectionAlertDue(lastAlertAt: string | null, now: Date): boolean {
  return !lastAlertAt || now.getTime() - new Date(lastAlertAt).getTime() >= 12 * 3600_000;
}
