// Fixed public sources: no AI or paid scraping is needed to read them.
export type OfficialFeed = { kind: "RSS"; name: string; url: string; state: string; category: string };
export type OfficialPage = { kind: "Página"; name: string; url: string; state: string; category: string; link: RegExp };

export const OFFICIAL_FEEDS: OfficialFeed[] = [
  { kind: "RSS", url: "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/RSS", name: "Receita Federal", state: "BR", category: "tributario" },
  { kind: "RSS", url: "https://www.camara.leg.br/noticias/rss/dinamico/ECONOMIA", name: "Agência Câmara", state: "BR", category: "tributario" },
  { kind: "RSS", url: "https://agenciabrasil.ebc.com.br/rss/economia/feed.xml", name: "Agência Brasil", state: "BR", category: "tributario" },
  { kind: "RSS", url: "https://cfc.org.br/feed/", name: "Conselho Federal de Contabilidade", state: "BR", category: "contabil" },
  { kind: "RSS", url: "https://www12.senado.leg.br/noticias/feed/todasnoticias/RSS", name: "Agência Senado", state: "BR", category: "tributario" },
  { kind: "RSS", url: "https://goias.gov.br/economia/feed/", name: "Secretaria da Economia/GO", state: "GO", category: "tributario" },
];

export const OFFICIAL_PAGES: OfficialPage[] = [
  { kind: "Página", url: "https://www.in.gov.br/servicos/diario-oficial-da-uniao/destaques-do-diario-oficial-da-uniao", name: "Diário Oficial da União", state: "BR", category: "dou", link: /\/web\/dou\/|\/-\// },
  // CONFAZ blocks requests from servers outside Brazil (always times out); Gemini search still covers it.
  { kind: "Página", url: "https://www.gov.br/fazenda/pt-br/assuntos/noticias", name: "Ministério da Fazenda", state: "BR", category: "tributario", link: /\/assuntos\/noticias\/\d{4}\// },
  { kind: "Página", url: "https://www.fazenda.mg.gov.br/noticias/", name: "SEF/MG", state: "MG", category: "tributario", link: /\/noticias\/\d{4}\/.+\/index.html/ },
  { kind: "Página", url: "https://www.fazenda.pr.gov.br/Noticias", name: "SEFA/PR", state: "PR", category: "tributario", link: /\/Noticia\// },
  { kind: "Página", url: "https://receita.fazenda.rs.gov.br/noticias", name: "Receita Estadual/RS", state: "RS", category: "tributario", link: /\/noticias\/.+/ },
  { kind: "Página", url: "https://www.sef.sc.gov.br/noticias", name: "SEF/SC", state: "SC", category: "tributario", link: /\/noticias\/.+/ },
  { kind: "Página", url: "https://sefaz.es.gov.br/Noticias", name: "SEFAZ/ES", state: "ES", category: "tributario", link: /\/Noticia\/|sefaz\.es\.gov\.br\/[a-z0-9]+(?:-[a-z0-9]+){3,}\/?$/ },
  { kind: "Página", url: "https://www.economia.df.gov.br/noticias", name: "Secretaria de Economia/DF", state: "DF", category: "tributario", link: /\/w\// },
  { kind: "Página", url: "https://www.sefaz.ms.gov.br/noticias-nfcon/", name: "SEFAZ/MS", state: "MS", category: "tributario", link: /\/noticias[^/]*\/.+/ },
  { kind: "Página", url: "https://www.sefaz.pe.gov.br/Noticias", name: "SEFAZ/PE", state: "PE", category: "tributario", link: /\/Noticias(-Destaque)?\/Paginas\// },
  { kind: "Página", url: "https://www.sfp.sp.gov.br/sefaz/noticias", name: "SEFAZ/SP", state: "SP", category: "tributario", link: /\/sefaz\/noticias\/[^/]+/ },
  { kind: "Página", url: "https://portal.fazenda.rj.gov.br/noticias/", name: "SEFAZ/RJ", state: "RJ", category: "tributario", link: /\/noticias\/[^/]+/ },
  { kind: "Página", url: "https://www.sefaz.ba.gov.br/noticias/", name: "SEFAZ/BA", state: "BA", category: "tributario", link: /\/noticias\/[^/]+/ },
  { kind: "Página", url: "https://www.gov.br/empresas-e-negocios/pt-br/drei/noticias", name: "DREI", state: "BR", category: "societario", link: /\/drei\/[^/]+/ },
  { kind: "Página", url: "https://www.cpc.org.br/CPC", name: "Comitê de Pronunciamentos Contábeis", state: "BR", category: "contabil", link: /\/CPC\/Site\/Comunicacao\/Comunicado|\/CPC\/Audiencias-e-Consultas\// },
  { kind: "Página", url: "https://www.ifrs.org/news-and-events/news/", name: "IFRS Foundation", state: "BR", category: "contabil", link: /\/news-and-events\/news\/\d{4}\// },
];

/** Article link shapes for state pages kept only in the database (matched by host). */
export const STATE_PAGE_LINKS: Record<string, RegExp> = {
  "www5.sefaz.mt.gov.br": /\/w\/[^/]+/,
  "www.sefaz.am.gov.br": /\/noticias\/\d+/,
  "sefaz.pb.gov.br": /\/announcements\/\d+-/,
};

export const OFFICIAL_SOURCE_SUMMARY = [...OFFICIAL_FEEDS, ...OFFICIAL_PAGES].map(({ kind, name, url, state }) => ({ kind, name, url, state }));

/** Four listing pages per two-hour run; every fixed page is visited within four runs. */
export function officialPageBatch(now: Date, size = 4): OfficialPage[] {
  const n = Math.min(size, OFFICIAL_PAGES.length);
  const start = ((Math.floor(now.getTime() / (2 * 3600_000)) * n) % OFFICIAL_PAGES.length + OFFICIAL_PAGES.length) % OFFICIAL_PAGES.length;
  return Array.from({ length: n }, (_, i) => OFFICIAL_PAGES[(start + i) % OFFICIAL_PAGES.length]).filter((source): source is OfficialPage => !!source);
}
