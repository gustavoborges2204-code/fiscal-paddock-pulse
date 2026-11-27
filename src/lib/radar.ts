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

export const STATES = ["SP", "RJ", "MG", "RS", "PR", "SC", "BA", "GO", "PE"] as const;
export const NATIONAL = "BR";
export const DAILY_LIMITS = [3, 5, 10] as const;
export const SEND_HOURS = Array.from({ length: 18 }, (_, i) => `${String(i + 5).padStart(2, "0")}:00`);

export const STATE_NAMES: Record<string, string> = {
  BR: "Federal", SP: "São Paulo", RJ: "Rio de Janeiro", MG: "Minas Gerais", RS: "Rio Grande do Sul",
  PR: "Paraná", SC: "Santa Catarina", BA: "Bahia", GO: "Goiás", PE: "Pernambuco",
};

export type NewsItem = {
  id: string; title: string; summary: string; bullets: string[]; source: string; url: string | null;
  state: string; category: string; tax: string | null; section: string; read_minutes: number; published_at: string;
};
export type RaceEvent = {
  id: string; series: string; title: string; modality: string; starts_at: string;
  duration_minutes: number; channel: string; stream_url: string | null;
};
export type Preferences = {
  states: string[]; categories: string[]; send_time: string; daily_limit: number; emails: string[]; active: boolean;
};

/** Picks the items that go in the daily e-mail, newest first, honouring states, themes and the daily limit. */
export function selectDigestItems(news: NewsItem[], prefs: Pick<Preferences, "states" | "categories" | "daily_limit">): NewsItem[] {
  const wantsDou = prefs.categories.includes("dou");
  return news
    .filter((n) => prefs.states.includes(n.state))
    .filter((n) => prefs.categories.includes(n.category) || (wantsDou && n.source === "Diário Oficial da União"))
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, prefs.daily_limit);
}

/** Date (YYYY-MM-DD) and HH:MM in Brasília time. */
export function brtParts(now: Date): { date: string; time: string } {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p["year"]}-${p["month"]}-${p["day"]}`, time: `${p["hour"]}:${p["minute"]}` };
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
