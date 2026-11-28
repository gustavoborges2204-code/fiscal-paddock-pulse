import { CalendarIcon } from "./Shell";
import { fmtTime, fmtWeekday, googleCalendarUrl, type RaceEvent } from "@/lib/radar";

export function RaceRow({ ev, compact }: { ev: RaceEvent; compact?: boolean }) {
  return (
    <div className="py-4 md:py-5 grid grid-cols-[60px_minmax(0,1fr)_auto] md:grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 md:gap-4 border-b border-line last:border-b-0">
      <div className="border-l-2 border-bronze pl-2.5">
        <p className="font-display text-[20px] md:text-[22px] leading-none">{fmtTime(ev.starts_at)}</p>
        <p className="text-[11px] text-muted-foreground mt-2">{fmtWeekday(ev.starts_at, compact ? "short" : "long")}</p>
      </div>
      <div className="min-w-0">
        <p className="text-[14px] font-medium leading-snug break-words">{ev.title}</p>
        <p className="text-[12px] text-muted-foreground mt-0.5">{ev.channel}</p>
      </div>
      {compact ? (
        <a
          href={googleCalendarUrl(ev)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Adicionar ${ev.title} ao Google Agenda`}
          className="w-11 h-11 shrink-0 rounded-full bg-card ring-1 ring-line grid place-items-center text-bronze hover:ring-bronze transition"
        >
          <CalendarIcon />
        </a>
      ) : (
        <a
          href={googleCalendarUrl(ev)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Agendar ${ev.title} no Google Agenda`}
          className="h-10 px-4 md:px-5 shrink-0 rounded-full bg-card border border-line text-bronze text-[14px] font-medium grid place-items-center hover:border-bronze transition"
        >
          Agendar
        </a>
      )}
    </div>
  );
}
