import { describe, expect, it } from 'vitest';
import { chunks, collectionAlertDue, googleFailure, hasTwoCollectionFailures, pageGroup, sourceRefusalPause, SOURCE_TIMEOUT_MS, STALE_RUN_MS } from '@/lib/collection-rules';
import { newsSourceSchema } from '@/lib/news-source-schema';
import { feedEntries } from '@/lib/official-news';

describe('bounded collections', () => {
  it('caps every page stage at four sources', () => {
    const sources = Array.from({ length: 19 }, (_, i) => i);
    const now = new Date('2026-12-10T00:00:00Z');
    for (let slot = 0; slot < 4; slot++) expect(pageGroup(sources, now, slot).length).toBeLessThanOrEqual(4);
    const visited = new Set(Array.from({ length: 5 }, (_, cycle) => Array.from({ length: 4 }, (_, slot) => pageGroup(sources, new Date(now.getTime() + cycle * 7200000), slot)).flat()).flat());
    expect(visited.size).toBe(19);
  });
  it('limits a source to 15 seconds', () => expect(SOURCE_TIMEOUT_MS).toBe(15000));
  it('marks stopped runs after ten minutes', () => expect(STALE_RUN_MS).toBe(600000));
  it('batches videos.list with no more than 50 IDs', () => {
    const batches = chunks(Array.from({ length: 123 }, (_, i) => `video-${i}`));
    expect(batches.map(b => b.length)).toEqual([50, 50, 23]);
    expect(batches.flat().length).toBe(123);
  });
  it('distinguishes invalid API key from a bad request and redacts the key', () => {
    expect(googleFailure(400, '{"reason":"API_KEY_INVALID"}').kind).toBe('chave inválida');
    const bad = googleFailure(400, 'Unsupported field thinkingBudget secret-test-key', 'secret-test-key');
    expect(bad.kind).toBe('erro na requisição'); expect(bad.message).toContain('Unsupported field thinkingBudget');
    expect(bad.message).not.toContain('secret-test-key');
  });
  it('keeps model and quota errors distinct and omits the quota JSON', () => {
    expect(googleFailure(404, 'Model not found').kind).toBe('modelo indisponível');
    expect(googleFailure(429, '{"error":{"message":"Search Queries per day"}}')).toEqual({ kind: 'cota esgotada', message: 'cota Gemini esgotada' });
  });
  it('pauses only access refusals for six hours', () => {
    const now = new Date('2026-12-17T00:00:00Z');
    for (const status of [401, 403, 429, 526]) expect(sourceRefusalPause(status, now)).toBe('2026-12-17T06:00:00.000Z');
    for (const status of [404, 500, undefined]) expect(sourceRefusalPause(status, now)).toBeNull();
  });
  it('reads Atom without replacing publication with updated time', () => {
    const rows = feedEntries('<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>ICMS</title><link rel="alternate" href="https://www.gov.br/norma"/><summary>Uma mudança oficial.</summary><published>2026-12-09T12:00:00Z</published><updated>2026-12-10T12:00:00Z</updated></entry></feed>');
    expect(rows[0]?.url).toBe('https://www.gov.br/norma'); expect(rows[0]?.published_at).toBe('2026-12-09T12:00:00Z');
  });
  it('alerts only after two consecutive failed or interrupted collections', () => {
    expect(hasTwoCollectionFailures(['erro', 'interrompido', 'ok'])).toBe(true);
    expect(hasTwoCollectionFailures(['erro', 'ok', 'erro'])).toBe(false);
    expect(hasTwoCollectionFailures(['erro'])).toBe(false);
  });
  it('allows at most one collection alert every twelve hours', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    expect(collectionAlertDue('2026-12-14T00:00:01Z', now)).toBe(false);
    expect(collectionAlertDue('2026-12-14T00:00:00Z', now)).toBe(true);
    expect(collectionAlertDue(null, now)).toBe(true);
  });
  it('allows source kind, category and all states but rejects private destinations', () => {
    const draft = { name: 'Fonte oficial', url: 'https://www.gov.br/noticias/RSS', kind: 'RSS', state: 'AC', category: 'contabil', active: false };
    expect(newsSourceSchema.safeParse(draft).success).toBe(true);
    expect(newsSourceSchema.safeParse({ ...draft, url: 'https://127.0.0.1/private' }).success).toBe(false);
    expect(newsSourceSchema.safeParse({ ...draft, state: 'XX' }).success).toBe(false);
  });
});
