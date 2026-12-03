import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { refreshRaces } from "@/lib/radar.functions";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { Badge, CalendarIcon, Chip, EmptyState, SectionTitle, Shell } from "@/components/radar/Shell";
import { RaceRow } from "@/components/radar/RaceRow";
import { racesQuery } from "@/lib/queries";
import { fmtDay, fmtTime, fmtWeekday, googleCalendarUrl, type RaceEvent } from "@/lib/radar";

export const Route = createFileRoute("/automobilismo")({
  validateSearch: zodValidator(z.object({ tipo: fallback(z.string(), "todas").default("todas") })),
  head: () => ({
    meta: [
      { title: "Grade Automobilismo — Radar & Paddock" },
      { name: "description", content: "Transmissões brasileiras de automobilismo real e virtual, com agendamento no Google Agenda em um clique." },
      { property: "og:title", content: "Grade Automobilismo — Radar & Paddock" },
      { property: "og:description", content: "Transmissões de automobilismo real e virtual no Brasil." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(racesQuery),
  component: Paddock,
});

function icsFor(events: RaceEvent[]) {
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[,;\\]/g, (c) => `\\${c}`);
  const body = events
    .map((e) => {
      const end = new Date(new Date(e.starts_at).getTime() + e.duration_minutes * 60_000).toISOString();
      return [
        "BEGIN:VEVENT", `UID:${e.id}@radar-paddock`, `DTSTAMP:${stamp(new Date().toISOString())}`,
        `DTSTART:${stamp(e.starts_at)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(e.title)}`,
        `DESCRIPTION:${esc(`Transmissão: ${e.channel}${e.stream_url ? ` — ${e.stream_url}` : ""}`)}`, `LOCATION:${esc(e.channel)}`,
        "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, "END:VALARM", "END:VEVENT",
      ].join("\r\n");
    })
    .join("\r\n");
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Radar & Paddock//PT-BR\r\n${body}\r\nEND:VCALENDAR`;
}

function downloadIcs(events: RaceEvent[]) {
  const blob = new Blob([icsFor(events)], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "grade-automobilismo.ics";
  a.click();
  URL.revokeObjectURL(a.href);
}

function Paddock() {
  const { tipo } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: races } = useSuspenseQuery(racesQuery);
  const qc = useQueryClient();
  const refresh = useServerFn(refreshRaces);
  const sync = useMutation({ mutationFn: () => refresh(), onSuccess: () => qc.invalidateQueries({ queryKey: racesQuery.queryKey }) });
  const list = races.filter((r) => tipo === "todas" || r.modality === tipo);
  const [next, ...rest] = list;

  const groups = new Map<string, RaceEvent[]>();
  for (const r of rest) {
    const k = fmtDay(r.starts_at, { year: "numeric", month: "2-digit", day: "2-digit" });
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const first = races[0]?.starts_at;
  const lastR = races.at(-1)?.starts_at;

  return (
    <Shell title="Grade Automobilismo" subtitle={first && lastR ? `Próximos dias · ${fmtDay(first, { day: "numeric" })}–${fmtDay(lastR, { day: "numeric", month: "short" }).replace(".", "")}` : "Sem transmissões"}>
      <div className="px-5 md:px-14 pt-5 md:pt-10 flex gap-2.5 overflow-x-auto [scrollbar-width:none]">
        <Chip active={tipo === "todas"} onClick={() => navigate({ search: { tipo: "todas" } })} className="h-11 md:h-9 text-[15px] md:text-[13px] px-5">Todas</Chip>
        <Chip active={tipo === "real"} onClick={() => navigate({ search: { tipo: "real" } })} className="h-11 md:h-9 text-[15px] md:text-[13px] px-5">
          <span className="md:hidden">Real (F1, Stock)</span><span className="hidden md:inline">Real (F1, Stock Car, Copa Truck)</span>
        </Chip>
        <Chip active={tipo === "virtual"} onClick={() => navigate({ search: { tipo: "virtual" } })} className="h-11 md:h-9 text-[15px] md:text-[13px] px-5">
          <span className="md:hidden">Virtual (iRacing)</span><span className="hidden md:inline">Virtual / E-sports (iRacing, F1BC, F1 Brasil)</span>
        </Chip>
      </div>

      <div className="px-5 md:px-14 pt-6 max-w-[1200px] space-y-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-[12px] text-muted-foreground">
          <p className="min-w-0">
            {sync.data
              ? `${sync.data.saved} transmissões atualizadas (YouTube: ${sync.data.youtube}, Tomada de Tempo: ${sync.data.tomadaDeTempo}).${sync.data.errors.length ? " Avisos: " + sync.data.errors.join("; ") : ""}`
               : sync.isError ? "Não consegui atualizar agora. Tente de novo em instantes." : "Fontes: canais oficiais e esportivos no YouTube e Tomada de Tempo. Motociclismo: somente Moto1000 GP oficial. Atualiza sozinho a cada 6 horas."}
          </p>
          <div className="flex items-center gap-2 shrink-0">
          <Link to="/canais" className="text-[13px] text-bronze hover:underline">Canais</Link>
          <button type="button" disabled={sync.isPending} onClick={() => sync.mutate()} className="h-9 px-4 rounded-full bg-card border border-line text-bronze text-[13px] font-medium hover:border-bronze disabled:opacity-60 shrink-0">
            {sync.isPending ? "Buscando…" : "Atualizar grade"}
          </button>
          </div>
        </div>
        {!next && <EmptyState title="Nenhuma transmissão" text="Não há eventos programados neste filtro nos próximos dias." />}
        {next && (
          <article className="relative overflow-hidden bg-card border border-line border-l-4 border-l-bronze rounded-[14px] shadow-card p-5 md:p-10 md:grid md:grid-cols-[260px_minmax(0,1fr)] md:gap-12 md:items-end">
            <div aria-hidden="true" className="checker-fade absolute top-0 right-0 h-full w-40 md:w-64 pointer-events-none" />
            <div className="relative">
              <div className="flex items-center gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-bronze animate-pulse" />
                <SectionTitle>Ao Vivo a seguir</SectionTitle>
              </div>
              <p className="font-display text-[64px] md:text-[72px] leading-none font-medium mt-4">{fmtTime(next.starts_at)}</p>
              <p className="text-[13px] text-muted-foreground mt-2">{fmtWeekday(next.starts_at)}, {fmtDay(next.starts_at)}</p>
              <div className="w-12 h-px bg-bronze my-6 md:hidden" />
            </div>
            <div className="relative">
              <h1 className="font-display text-[26px] md:text-[30px] leading-[1.2]">{next.title}</h1>
              <div className="mt-4 flex gap-2 flex-wrap"><Badge>{next.channel}</Badge><Badge tone="bronze">{next.modality === "virtual" ? "Virtual" : "Real"}</Badge></div>
              <div className="mt-7 flex flex-col md:flex-row gap-3">
                <a
                  href={googleCalendarUrl(next)}
                  target="_blank"
                  rel="noreferrer"
                  className="h-[52px] px-7 rounded-full bg-bronze text-white text-[15px] font-medium inline-flex items-center justify-center gap-2.5 hover:opacity-90 transition"
                >
                  <CalendarIcon className="w-5 h-5" /> Agendar no Google Calendar
                </a>
                {next.stream_url && (
                  <a href={next.stream_url} target="_blank" rel="noreferrer" className="h-[52px] px-7 rounded-full bg-card border border-line text-bronze text-[15px] font-medium inline-flex items-center justify-center">
                    Onde assistir ↗
                  </a>
                )}
              </div>
            </div>
          </article>
        )}

        {groups.size > 0 && (
          <div className="grid md:grid-cols-2 gap-6">
            {[...groups.values()].map((evs) => (
              <section key={evs[0]!.id} className="relative overflow-hidden bg-panel border border-line rounded-[14px] px-4 md:px-8 py-6 md:py-7">
                <div className="race-stripe absolute inset-x-0 top-0" aria-hidden="true" />
                <h2 className="font-display text-[22px] md:text-[24px] capitalize">{fmtWeekday(evs[0]!.starts_at)}, {fmtDay(evs[0]!.starts_at)}</h2>
                <p className="text-[12px] text-muted-foreground mt-1">{evs.length} {evs.length === 1 ? "transmissão" : "transmissões"}</p>
                <div className="mt-2">{evs.map((e) => <RaceRow key={e.id} ev={e} />)}</div>
              </section>
            ))}
          </div>
        )}

        {list.length > 0 && (
          <section className="bg-card border border-line border-l-4 border-l-sage rounded-[14px] px-4 md:px-8 py-6 grid md:grid-cols-[minmax(0,1fr)_auto] gap-4 items-center">
            <div>
              <SectionTitle>Sincronizar</SectionTitle>
              <p className="text-[13px] text-muted-foreground mt-2">Baixe todas as {list.length} transmissões deste filtro e importe no Google Agenda de uma vez, com lembrete de 30 min.</p>
            </div>
            <div className="grid grid-cols-1 sm:flex gap-3">
              <button type="button" onClick={() => downloadIcs(list)} className="h-11 px-6 rounded-full bg-card border border-line text-bronze text-[14px] font-medium hover:border-bronze">
                Baixar agenda (.ics)
              </button>
              <a href="https://calendar.google.com/calendar/u/0/r/settings/export" target="_blank" rel="noreferrer" className="h-11 px-6 rounded-full bg-card border border-line text-[14px] text-muted-foreground grid place-items-center hover:text-ink">
                Importar no Google ↗
              </a>
            </div>
          </section>
        )}
      </div>
    </Shell>
  );
}
