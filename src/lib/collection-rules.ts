export const SOURCE_TIMEOUT_MS = 15_000;
export const STALE_RUN_MS = 10 * 60_000;
export const PAGE_GROUP_SIZE = 4;
export const GEMINI_NEWS_MODEL = 'gemini-3.8-flash';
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
  return { kind, message: `Gemini [${status}] · ${kind}: ${safe}` };
}
export function chunks<T>(values: T[], size = 50): T[][] {
  return Array.from({ length: Math.ceil(values.length / size) }, (_, i) => values.slice(i * size, (i + 1) * size));
}
