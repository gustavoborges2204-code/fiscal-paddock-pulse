// Client-safe shared types, constants and pure rules for Radar & Paddock.
export const TZ = "America/Sao_Paulo";

export const CATEGORIES = [
  { id: "tributario", label: "Tributário & Fiscal" },
  { id: "trabalhista", label: "Trabalhista & Previdenciário" },
  { id: "societario", label: "Societário" },
  { id: "contabil", label: "Contabilidade & IFRS" },
  { id: "economia", label: "Economia & Negócios" },
  { id: "dou", label: "Diário Oficial da União" },
] as const;

export const STATES = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"] as const;
export const NATIONAL = "BR";
export const DAILY_LIMITS = [3, 5, 10] as const;
export const SEND_HOURS = Array.from({ length: 18 }, (_, i) => `${String(i + 5).padStart(2, "0")}:00`);

export const STATE_NAMES: Record<string, string> = {
  BR: "Federal", AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará",
  DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso",
  MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco",
  PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia",
  RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

export type NewsItem = {
  id: string; title: string; summary: string; bullets: string[]; source: string; url: string | null;
  state: string; category: string; tax: string | null; section: string; read_minutes: number; published_at: string;
  /** Individual CONFAZ acts when this card represents a same-type, same-day group. */
  acts?: NewsItem[];
};
export type NewsImpact = "alto" | "medio" | "baixo";

const normalized = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Fiscal official sources are always eligible, regardless of an imperfect feed category or headline. */
export function isFiscalSource(source: string, url?: string | null): boolean {
  const name = normalized(source);
  if (/confaz|receita federal|\bsefaz\b|\bsef[\/]|\bsefa[\/]|secretaria (?:da|de) (?:fazenda|economia)|receita estadual|conselho federal de contabilidade|comite de pronunciamentos contabeis|\bcfc\b|\bcpc\b/.test(name)) return true;
  try {
    return !!url && /(?:^|\.)(?:confaz\.fazenda\.gov\.br|gov\.br|fazenda\.[a-z]{2}\.gov\.br|sefaz\.[a-z]{2}\.gov\.br|cfc\.org\.br|cpc\.org\.br)$/.test(new URL(url).hostname) && /receita|fazenda|sefaz|confaz|cfc|cpc/.test(normalized(`${new URL(url).hostname} ${source}`));
  } catch { return false; }
}

const FISCAL_TERMS = /tribut|fiscal|imposto|\bicms\b|\bibs\b|\bcbs\b|imposto seletivo|\bpis\b|cofins|\bipi\b|\birpj\b|\birpf\b|\bcsll\b|\biss\b|simples nacional|convenio|protocolo|ajuste sinief|\bsped\b|\bnf-?e\b|\bct-?e\b|reforma tributaria|confaz|receita federal|esocial|\bfgts\b|contabil|\bcpc\b|\bcfc\b|\bifrs\b|trabalhista|previdenci/;
/** Keyword check alone, for sources that publish everything from an official site (no automatic pass). */
export const hasFiscalTerms = (text: string): boolean => FISCAL_TERMS.test(normalized(text));
/** Only tax, fiscal, accounting and labour content reaches public pages and the briefing. */
export function isFiscalNews(n: Pick<NewsItem, "title" | "summary" | "source" | "category" | "tax" | "url">): boolean {
  if (isFiscalSource(n.source, n.url)) return true;
  if (!["tributario", "trabalhista", "contabil", "dou"].includes(n.category)) return false;
  return FISCAL_TERMS.test(normalized(`${n.title} ${n.summary} ${n.tax ?? ""}`));
}

/** Deterministic practical urgency: legal changes/deadlines first, guidance next, general news last. */
export function newsImpact(n: Pick<NewsItem, "title" | "summary" | "tax" | "category">): NewsImpact {
  const text = `${n.title} ${n.summary}`.toLowerCase();
  if (n.category === "dou" || n.tax === "IBS" || n.tax === "CBS" || /reforma tribut|instru[cç][aã]o normativa|conv[eê]nio|decreto|lei complementar|nova obriga|prazo|multa|al[ií]quota/.test(text)) return "alto";
  if (/regulament|orienta|esclare|atualiza|consulta p[úu]blica|calend[áa]rio|comunicado|nota t[ée]cnica/.test(text)) return "medio";
  return "baixo";
}

export type RaceEvent = {
  id: string; series: string; title: string; modality: string; starts_at: string;
  duration_minutes: number; channel: string; stream_url: string | null;
};
export type DigestSection = "tributario" | "automobilismo";
export type Preferences = {
  states: string[]; categories: string[]; send_time: string; daily_limit: number; emails: string[]; active: boolean;
  recipient_sections: Record<string, DigestSection[]>;
};

/** New and previously unconfigured recipients keep the existing fiscal-only briefing. */
export function defaultRecipientSections(email: string): DigestSection[] {
  return email.trim().toLowerCase() === "gustavoborges2204@gmail.com" ? ["tributario", "automobilismo"] : ["tributario"];
}

export function sectionsForRecipient(prefs: Pick<Preferences, "recipient_sections">, email: string): DigestSection[] {
  const normalizedEmail = email.trim().toLowerCase();
  const saved = Object.entries(prefs.recipient_sections).find(([key]) => key.toLowerCase() === normalizedEmail)?.[1];
  const valid = saved?.filter((section): section is DigestSection => section === "tributario" || section === "automobilismo") ?? [];
  return valid.length ? [...new Set(valid)] : defaultRecipientSections(email);
}

type ConfazAct = { key: string; kind: "Protocolo" | "Convênio" | "Ajuste"; domain: string; number: number; year: string };
function confazAct(n: NewsItem): ConfazAct | null {
  if (!/confaz/i.test(n.source) || n.acts?.length) return null;
  const match = n.title.match(/\b(protocolo|conv[eê]nio|ajuste)\s+(icms|sinief)?\s*(?:n[º°o.]?\s*)?(\d{1,4})(?:\/(\d{2,4}))?/i);
  const rawKind = match?.[1], number = match?.[3];
  if (!match || !rawKind || !number) return null;
  const kind = /^protocolo/i.test(rawKind) ? "Protocolo" : /^conv/i.test(rawKind) ? "Convênio" : "Ajuste";
  const domain = match[2]?.toUpperCase() ?? "";
  const year = match[4] ?? "";
  return { key: `${brtParts(new Date(n.published_at)).date}|${kind}|${domain}`, kind, domain, number: Number(number), year };
}

/** One expandable item per CONFAZ act type and Brasília day, with acts in numeric order. */
export function groupConfazActs(news: NewsItem[]): NewsItem[] {
  const groups = new Map<string, { act: ConfazAct; items: { item: NewsItem; number: number }[] }>();
  for (const item of news) {
    const act = confazAct(item);
    if (!act) continue;
    const group = groups.get(act.key) ?? { act, items: [] };
    group.items.push({ item, number: act.number });
    groups.set(act.key, group);
  }
  const emitted = new Set<string>();
  return news.flatMap(item => {
    const act = confazAct(item);
    if (!act) return [item];
    const group = groups.get(act.key);
    if (!group || group.items.length < 2) return [item];
    if (emitted.has(act.key)) return [];
    emitted.add(act.key);
    const acts = group.items.sort((a, b) => a.number - b.number || a.item.title.localeCompare(b.item.title)).map(entry => entry.item);
    const first = acts[0], last = acts[acts.length - 1];
    if (!first || !last) return [item];
    const plural = group.act.kind === "Protocolo" ? "Protocolos" : group.act.kind === "Convênio" ? "Convênios" : "Ajustes";
    const type = `${plural}${group.act.domain ? ` ${group.act.domain}` : ""}`;
    const year = group.act.year || last.published_at.slice(2, 4);
    return [{
      ...item, id: `confaz-${act.key}`, source: "CONFAZ", url: null, bullets: [], acts,
      title: `CONFAZ publicou ${acts.length} ${type} (${group.items[0]?.number ?? ""} a ${group.items[group.items.length - 1]?.number ?? ""}/${year})`,
      summary: `${acts.length} atos do mesmo tipo publicados pelo CONFAZ neste dia. Abra o grupo para consultar cada ato na fonte oficial.`,
      read_minutes: acts.reduce((sum, actItem) => sum + actItem.read_minutes, 0),
    }];
  });
}

/** Picks items honouring states, themes and the daily limit; e-mail can prioritize practical impact. */
export function selectDigestItems(news: NewsItem[], prefs: Pick<Preferences, "states" | "categories" | "daily_limit">, prioritizeImpact = false): NewsItem[] {
  const wantsDou = prefs.categories.includes("dou");
  const impactRank = { alto: 0, medio: 1, baixo: 2 };
  return groupConfazActs(news)
    .filter(isFiscalNews)
    .filter((n) => prefs.states.includes(n.state))
    .filter((n) => prefs.categories.includes(n.category) || (wantsDou && n.source === "Diário Oficial da União"))
    .sort((a, b) => prioritizeImpact && impactRank[newsImpact(a)] !== impactRank[newsImpact(b)]
      ? impactRank[newsImpact(a)] - impactRank[newsImpact(b)]
      : b.published_at.localeCompare(a.published_at))
    .slice(0, prefs.daily_limit);
}

export type FiscalFilter = { id: string; label: string };

/** The Tributário filter row: everything, the reform, Federal and every one of the 27 states. */
export const FISCAL_FILTERS: FiscalFilter[] = [
  { id: "todos", label: "Todos" },
  { id: "reforma", label: "Reforma" },
  { id: NATIONAL, label: "Federal" },
  ...STATES.map((s) => ({ id: s, label: s })),
];

/** Which fiscal news a Tributário filter keeps. */
export function fiscalMatches(n: NewsItem, f: string): boolean {
  if (!isFiscalNews(n)) return false;
  if (f === "todos") return true;
  if (f === "reforma") return n.tax === "IBS" || n.tax === "CBS" || /reforma/i.test(n.title);
  return n.state === f;
}

/** Each collection run searches a rotating slice of states, so all 27 are covered within a few runs. */
export function stateRotation(now: Date, size = 9): string[] {
  const slot = Math.floor(now.getTime() / (2 * 3600_000));
  const n = Math.min(size, STATES.length);
  const start = (((slot * n) % STATES.length) + STATES.length) % STATES.length;
  return Array.from({ length: n }, (_, i) => STATES[(start + i) % STATES.length] as string);
}

/** Collected broadcasts are kept only if they start between 3 h ago and 14 days ahead. */
export function inCollectWindow(startsAt: string, now: Date): boolean {
  const t = new Date(startsAt).getTime();
  return t >= now.getTime() - 3 * 3600_000 && t <= now.getTime() + 14 * 86400_000;
}

/** Date (YYYY-MM-DD) and HH:MM in Brasília time. */
export function brtParts(now: Date): { date: string; time: string } {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p["year"]}-${p["month"]}-${p["day"]}`, time: `${p["hour"]}:${p["minute"]}` };
}

export const MAX_DIGEST_ATTEMPTS = 3;

/** Daily e-mail state for this check: due, not due, or out of attempts (3 failures today). */
export function digestState(sendTime: string, now: Date, lastSentOn: string | null, active: boolean, failuresToday: number): "due" | "not_due" | "exhausted" {
  if (!isDigestDue(sendTime, now, lastSentOn, active)) return "not_due";
  return failuresToday >= MAX_DIGEST_ATTEMPTS ? "exhausted" : "due";
}

/** Start of the current Brasília day as an ISO instant (Brazil has no daylight saving). */
export function brtDayStartIso(now: Date): string {
  return new Date(`${brtParts(now).date}T00:00:00-03:00`).toISOString();
}

/** Never relax saved states/themes. Prefer today's matching news, otherwise recent matching highlights. */
export function selectDigestWithFallback(news: NewsItem[], prefs: Pick<Preferences, "states" | "categories" | "daily_limit">, now = new Date()): { items: NewsItem[]; fallback: boolean } {
  const recent = news.filter((n) => {
    const date = new Date(n.published_at).getTime();
    return date <= now.getTime() && date >= now.getTime() - 14 * 864e5;
  });
  const day = brtParts(now).date;
  const today = recent.filter((n) => brtParts(new Date(n.published_at)).date === day);
  const items = selectDigestItems(today, prefs, true);
  return items.length ? { items, fallback: false } : { items: selectDigestItems(recent, prefs, true), fallback: true };
}

/** The daily e-mail is due once per Brasília day, from the chosen time onwards. */
export function isDigestDue(sendTime: string, now: Date, lastSentOn: string | null, active: boolean): boolean {
  if (!active) return false;
  const { date, time } = brtParts(now);
  return lastSentOn !== date && time >= sendTime;
}

function gcalStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Official Google Calendar "create event" link for a broadcast. */
export function googleCalendarUrl(ev: Pick<RaceEvent, "title" | "starts_at" | "duration_minutes" | "channel" | "stream_url">): string {
  const start = new Date(ev.starts_at);
  const end = new Date(start.getTime() + ev.duration_minutes * 60_000);
  const details = [`Transmissão: ${ev.channel}`, ev.stream_url ? `Assistir: ${ev.stream_url}` : "", "Lembrete: 30 min antes — via Radar & Paddock"]
    .filter(Boolean).join("\n");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title,
    dates: `${gcalStamp(start)}/${gcalStamp(end)}`,
    details,
    location: ev.channel,
    ctz: TZ,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function fmtTime(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}
export function fmtWeekday(iso: string, style: "long" | "short" = "long") {
  const s = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: style }).format(new Date(iso)).replace(".", "");
  const w = s.split("-")[0] ?? s;
  return w.charAt(0).toUpperCase() + w.slice(1);
}
export function fmtDay(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, ...opts }).format(new Date(iso));
}
export function categoryLabel(id: string) {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export const MOTO1000_CHANNEL_ID = "UChE-xkHK4n0Sorm_L3acZCg";
/** Only the verified Moto1000 YouTube channel may supply motorcycle races. */
export function isWantedRace(series: string, title: string, origin?: { source: string; channelId: string | null }): boolean {
  const t = `${series} ${title}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/treino|classifica|qualify|quali\b|\bfp[1-3]\b|practice|shootout|superpole|warm.?up|podcast/.test(t)) return false;
  // Shows, recaps and talk programmes are not race broadcasts.
  if (/programa|talk ?show|bate.?papo|entrevista|resumo|melhores momentos|highlights|compacto|reprise|analise|debate|mesa redonda|pre.?(corrida|prova|race)|pos.?(corrida|prova|race)|bastidores|apresentacao|lancamento|shakedown|\btestes?\b|test day|react|noticias|jornal/.test(t)) return false;
  if (/motogp|moto ?2|moto ?3|motoe|superbike|wsbk|motovelocidade|motocross|supercross|moto\s*1000|\bmoto\b|motociclismo|motorcycle/.test(t)) {
    return origin?.source === "youtube" && origin.channelId === MOTO1000_CHANNEL_ID;
  }
  // Positive race signal is required on every source, not just general sports channels.
  const headline = title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/\bcorridas?\b|\brace\b|racing|\betapa\b|\bgp\b|grand prix|\beprix\b|e-prix|\bprova\b|nascar|stock car|endurance|\bimsa\b|24\s*h|6\s*h|1000\s*(km|milhas)|500\s*milhas/.test(headline)) return true;
  const genericChampionship = /\bseries\b|circuito|campeonato|\bcopa\b|\bcup\b|\bt[1-5]\b|temporada/.test(headline);
  const motorsport = /nascar|stock car|formula|\bf[1-4]\b|indy|kart|truck|\btcr\b|\bgt[34]\b|porsche|ferrari|lamborghini|mclaren|hypercar|lmdh|lmgt|\bwec\b|rally|velocidade|automobilismo|\brace\b|racing|corrida/.test(normalized(`${series} ${title}`));
  return genericChampionship && motorsport;
}
