import { describe, expect, it, vi, afterEach } from 'vitest';
const fixtures = vi.hoisted(() => ({ writes: [] as unknown[], progress: [] as unknown[], pauses: [] as unknown[], sources: [
  { name: 'Receita', url: 'https://www.gov.br/receita/RSS', kind: 'RSS', state: 'BR', category: 'tributario' },
  { name: 'Fonte lenta', url: 'https://www.gov.br/lenta/RSS', kind: 'RSS', state: 'BR', category: 'tributario' },
] as { id?: string; name: string; url: string; kind: string; state: string; category: string; paused_until?: string | null; pause_reason?: string | null; consecutive_pauses?: number; needs_review?: boolean; last_note?: string | null }[] }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  from: () => ({ select: () => ({ gte: () => ({ limit: async () => ({ data: [], error: null }) }) }),
    upsert: async (rows: unknown) => { fixtures.writes.push(rows); return { error: null }; },
    update: (values: unknown) => { fixtures.pauses.push(values); return { eq: async () => ({ error: null }) }; } }),
} }));
vi.mock('@/lib/jobs.server', () => ({ acquireJobLease: async () => async () => {}, jobPause: async () => null, pauseJob: async () => {} }));
vi.mock('@/lib/news-sources.server', () => ({ loadNewsSources: async () => fixtures.sources }));
import { collectNews } from '@/lib/news.server';
afterEach(() => {
  vi.unstubAllGlobals(); fixtures.writes.length = 0; fixtures.progress.length = 0; fixtures.pauses.length = 0;
  fixtures.sources = [
    { name: 'Receita', url: 'https://www.gov.br/receita/RSS', kind: 'RSS', state: 'BR', category: 'tributario' },
    { name: 'Fonte lenta', url: 'https://www.gov.br/lenta/RSS', kind: 'RSS', state: 'BR', category: 'tributario' },
  ];
});
describe('incremental collection', () => {
  it('persists a successful source even when another source fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('lenta')) throw new Error('Fonte indisponível');
      return new Response('<rss><channel><item><title>ICMS nova obrigação</title><link>https://www.gov.br/receita/noticia</link><description>Uma nova obrigação fiscal entra em vigor para os contribuintes.</description><pubDate>Wed, 09 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>');
    }));
    const result = await collectNews(new Date('2026-12-10T00:00:00Z'), 22000, false, 'rss', 0, async value => { fixtures.progress.push(value); });
    expect(result.saved).toBe(1); expect(result.read).toBe(1); expect(result.failed).toBe(1);
    expect(result.errors).toEqual(['Fonte lenta: Fonte indisponível']);
    expect(fixtures.writes).toHaveLength(1); expect(fixtures.progress).toHaveLength(2);
    expect(result.sources).toEqual(['Receita']);
  });

  it('does not let official navigation links consume the three-article quota', async () => {
    fixtures.sources = [{ name: 'SEFAZ/ES', url: 'https://sefaz.es.gov.br/Noticias', kind: 'Página', state: 'ES', category: 'tributario' }];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/Noticia/')) return new Response('<html><head><meta property="article:published_time" content="2026-12-09T12:00:00Z"><meta name="description" content="A Secretaria publica orientação fiscal para os contribuintes do estado."></head><body><h1>Orientação tributária estadual</h1></body></html>');
      return new Response('<html><body><a href="/">Início</a><a href="/Noticias">Notícias</a><a href="/Servicos">Serviços</a><a href="/Noticia/orientacao">Orientação tributária estadual</a></body></html>');
    }));
    const result = await collectNews(new Date('2026-12-10T00:00:00Z'), 22000, false, 'states', 0);
    expect(result.saved).toBe(1);
    expect(fixtures.writes).toHaveLength(1);
    expect(JSON.stringify(fixtures.writes[0])).toContain('/Noticia/orientacao');
  });

  it('pauses a refused source for six hours without failing the collection', async () => {
    fixtures.sources = [{ id: 'ba', name: 'SEFAZ/BA', url: 'https://www.gov.br/ba/noticias', kind: 'Página', state: 'BA', category: 'tributario' }];
    vi.stubGlobal('fetch', vi.fn(async () => new Response('recusado', { status: 526 })));
    const result = await collectNews(new Date('2026-12-17T00:00:00Z'), 22000, false, 'states', 0);
    expect(result.failed).toBe(0);
    expect(result.paused).toBe(1);
    expect(result.errors).toEqual([]);
    expect(fixtures.pauses).toEqual([{ consecutive_pauses: 1, needs_review: false, paused_until: '2026-12-17T06:00:00.000Z', pause_reason: 'Acesso recusado (526)' }]);
  });

  it('marks the third consecutive refusal as needing review without failing the collection', async () => {
    fixtures.sources = [{ id: 'dou', name: 'Diário Oficial da União', url: 'https://www.gov.br/dou/noticias', kind: 'Página', state: 'BR', category: 'tributario', consecutive_pauses: 2 }];
    vi.stubGlobal('fetch', vi.fn(async () => new Response('recusado', { status: 403 })));
    const result = await collectNews(new Date('2026-12-17T00:00:00Z'), 22000, false, 'pages', 0);
    expect(result.failed).toBe(0);
    expect(result.review).toEqual(['Diário Oficial da União']);
    expect(fixtures.pauses).toEqual([{ consecutive_pauses: 3, needs_review: true, paused_until: null, pause_reason: 'Precisa de revisão após 3 recusas seguidas (última: 403)' }]);
  });

  it('skips an already paused source without fetching or recording another error', async () => {
    fixtures.sources = [{ id: 'dou', name: 'Diário Oficial da União', url: 'https://www.gov.br/dou/noticias', kind: 'Página', state: 'BR', category: 'tributario', paused_until: '2026-12-17T06:00:00.000Z' }];
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const result = await collectNews(new Date('2026-12-17T00:00:00Z'), 22000, false, 'pages', 0);
    expect(result.failed).toBe(0);
    expect(result.paused).toBe(1);
    expect(result.errors).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });

  it('stops fetching a source marked for review until it is edited', async () => {
    fixtures.sources = [{ id: 'ba', name: 'SEFAZ/BA', url: 'https://www.gov.br/ba/noticias', kind: 'Página', state: 'BA', category: 'tributario', needs_review: true }];
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const result = await collectNews(new Date('2026-12-17T03:00:00Z'), 22000, false, 'states', 0);
    expect(result.failed).toBe(0);
    expect(result.review).toEqual(['SEFAZ/BA']);
    expect(request).not.toHaveBeenCalled();
  });
});

describe('Google News by official domain', () => {
  const feed = (items: string) => `<rss><channel>${items}</channel></rss>`;
  const item = (title: string, id: string, site: string) => `<item><title>${title} - Sefaz</title><link>https://news.google.com/rss/articles/${id}?oc=5</link><pubDate>Wed, 09 Dec 2026 12:00:00 GMT</pubDate><source url="${site}">Sefaz</source></item>`;
  const source = { id: 'rj', name: 'SEFAZ/RJ · Google Notícias', url: 'https://news.google.com/rss/search?q=site:fazenda.rj.gov.br+when:7d&hl=pt-BR&gl=BR&ceid=BR:pt-419', kind: 'RSS', state: 'RJ', category: 'tributario' };
  const google = (xml: string, resolved: Record<string, string>) => vi.fn(async (url: string, init?: { body?: string }) => {
    if (url.includes('/rss/search')) return new Response(xml);
    if (url.includes('/rss/articles/')) return new Response('<c-wiz><div data-n-a-sg="sig" data-n-a-ts="123"></div></c-wiz>');
    const id = Object.keys(resolved).find(key => decodeURIComponent(init?.body ?? '').includes(key));
    return new Response(id ? `)]}'\n[["wrb.fr","Fbv4je","[\\"garturlres\\",\\"${resolved[id]}\\",1]"]]` : 'nada');
  });

  it('keeps only fiscal items of the official domain, with the original address', async () => {
    fixtures.sources = [source];
    vi.stubGlobal('fetch', google(feed(
      item('Sefaz altera prazo do ICMS', 'AAA', 'https://www.fazenda.rj.gov.br') +
      item('Secretário visita escola', 'BBB', 'https://www.fazenda.rj.gov.br') +
      item('ICMS sobe, diz jornal', 'CCC', 'https://jornal.example.com') +
      item('Novo convênio ICMS publicado', 'DDD', 'https://www.fazenda.rj.gov.br')),
      { AAA: 'https://portal.fazenda.rj.gov.br/noticias/prazo-icms', DDD: 'https://outro.example.com/noticia' }));
    const result = await collectNews(new Date('2026-12-10T00:00:00Z'), 22000, false, 'states', 0);
    expect(result.saved).toBe(1); expect(result.failed).toBe(0); expect(result.read).toBe(1);
    expect(fixtures.writes).toHaveLength(1);
    expect(fixtures.writes[0]).toMatchObject([{ title: 'Sefaz altera prazo do ICMS', url: 'https://portal.fazenda.rj.gov.br/noticias/prazo-icms', state: 'RJ', source: source.name }]);
  });

  it('keeps the Google link and notes it when the original address is not revealed', async () => {
    fixtures.sources = [source];
    vi.stubGlobal('fetch', google(feed(item('Sefaz altera prazo do ICMS', 'AAA', 'https://www.fazenda.rj.gov.br')), {}));
    const result = await collectNews(new Date('2026-12-10T00:00:00Z'), 22000, false, 'states', 0);
    expect(result.saved).toBe(1);
    expect(JSON.stringify(fixtures.writes[0])).toContain('https://news.google.com/rss/articles/AAA?oc=5');
    expect(fixtures.pauses).toContainEqual({ last_note: '1 link(s) mantido(s) no Google Notícias: endereço original não revelado' });
  });

  it('does not save the same headline twice when two sources of a state carry it', async () => {
    fixtures.sources = [source, { ...source, id: 'rj2', name: 'Governo do RJ · Google Notícias', url: 'https://news.google.com/rss/search?q=site:rj.gov.br+ICMS+when:7d&hl=pt-BR&gl=BR&ceid=BR:pt-419' }];
    vi.stubGlobal('fetch', google(feed(item('Sefaz altera prazo do ICMS', 'AAA', 'https://www.fazenda.rj.gov.br')), { AAA: 'https://portal.fazenda.rj.gov.br/noticias/prazo-icms' }));
    const result = await collectNews(new Date('2026-12-10T00:00:00Z'), 22000, false, 'states', 0);
    expect(result.read).toBe(2);
    expect(result.saved).toBeLessThanOrEqual(2);
    expect(new Set(fixtures.writes.flatMap(rows => (rows as { url: string }[]).map(row => row.url))).size).toBe(1);
  });
});
