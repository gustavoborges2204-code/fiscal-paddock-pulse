import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useIsOwner } from "@/hooks/use-owner";
import { DigestAlert } from "@/components/radar/DigestAlert";
import { Badge, EmptyState, SectionTitle, Shell } from "@/components/radar/Shell";
import { RaceRow } from "@/components/radar/RaceRow";
import { ConfazActs } from "@/components/radar/ConfazActs";
import { alertQuery, newsQuery, ownerPrefsQuery, prefsQuery, racesQuery } from "@/lib/queries";
import { fmtDay, fmtWeekday, selectDigestItems, STATE_NAMES } from "@/lib/radar";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Edição de hoje — Radar & Paddock" },
      { name: "description", content: "O briefing fiscal e tributário do dia e as próximas transmissões do automobilismo." },
      { property: "og:title", content: "Edição de hoje — Radar & Paddock" },
      { property: "og:description", content: "O briefing fiscal e tributário do dia e as próximas transmissões do automobilismo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(newsQuery),
      context.queryClient.ensureQueryData(racesQuery),
      context.queryClient.ensureQueryData(prefsQuery),
      context.queryClient.ensureQueryData(alertQuery),
    ]),
  component: Today,
});

function Today() {
  const { data: news } = useSuspenseQuery(newsQuery);
  const { data: races } = useSuspenseQuery(racesQuery);
  const { data: prefs } = useSuspenseQuery(prefsQuery);
  const owner = useIsOwner();
  const { data: ownerPrefs } = useQuery({ ...ownerPrefsQuery, enabled: owner });
  const now = new Date().toISOString();
  const picked = selectDigestItems(news, prefs);
  const [lead, ...rest] = picked;

  return (
    <Shell
      title={`Briefing de ${fmtWeekday(now).toLowerCase()}`}
      subtitle={fmtDay(now, { day: "numeric", month: "long", year: "numeric" })}
      footer={owner && ownerPrefs &&
        <footer className="hidden md:flex border-t border-line px-14 h-[66px] items-center text-[12px] text-muted-foreground">
          <p>
            Configuração atual: Envio diário às <b className="text-ink font-semibold">{ownerPrefs.send_time}</b> para{" "}
            <span className="text-ink">{ownerPrefs.emails.join(", ") || "nenhum destinatário"}</span>
            {!ownerPrefs.active && " (alerta pausado)"}
          </p>
          <Link to="/preferencias" className="ml-auto text-bronze hover:underline">Alterar preferências</Link>
        </footer>
      }
    >
      <DigestAlert />
      <div className="px-4 md:px-14 pt-6 md:pt-12 grid gap-6 md:gap-12 md:grid-cols-[minmax(0,1fr)_392px] max-w-[1400px]">
        <div className="space-y-6">
          {!lead ? (
            <EmptyState title="Nada novo por aqui" text="Nenhuma notícia combina com os estados e temas que você escolheu. Amplie suas preferências para ver mais." />
          ) : (
            <article className="relative overflow-hidden bg-card border border-line border-l-4 border-l-bronze rounded-[14px] shadow-card p-5 md:p-10">
              <div className="flex flex-wrap gap-2">
                <Badge>{lead.section || STATE_NAMES[lead.state]}</Badge>
                {lead.tax && <Badge>{lead.tax}</Badge>}
              </div>
              <h1 className="font-display text-[30px] md:text-[38px] leading-[1.12] font-medium tracking-[-0.01em] mt-6 max-w-[460px] text-balance">{lead.title}</h1>
              <div className="w-12 h-px bg-bronze my-7" />
              <p className="font-display text-[18px] leading-[1.6] text-ink/80 max-w-[580px]">{lead.summary}</p>
              <ConfazActs item={lead} />
              <div className="flex gap-6 mt-7 text-[12px]">
                <span className="text-muted-foreground">Publicado em {fmtDay(lead.published_at, { day: "numeric", month: "short", year: "numeric" })} · {lead.read_minutes} min de leitura</span>
                {lead.url && (
                  <a href={lead.url} target="_blank" rel="noreferrer" className="text-bronze hover:underline">
                    Ler {lead.source === "Diário Oficial da União" ? "no Diário Oficial" : `em ${lead.source}`} ↗
                  </a>
                )}
              </div>
            </article>
          )}
          {rest.map((n) => (
            <article key={n.id} className="bg-card border border-line rounded-[14px] px-4 md:px-10 py-6 md:py-7 grid grid-cols-[minmax(0,1fr)_auto] gap-4 md:gap-6">
              <div className="min-w-0">
                <p className="text-[11px] text-sage font-medium">{n.section || STATE_NAMES[n.state]} · <span className="text-muted-foreground">{fmtDay(n.published_at, { day: "numeric", month: "short", year: "numeric" })} · {n.source}</span></p>
                <h2 className="font-display text-[21px] leading-[1.35] mt-1.5">
                  {n.url ? <a href={n.url} target="_blank" rel="noreferrer" className="hover:text-bronze">{n.title}</a> : n.title}
                </h2>
                <ConfazActs item={n} />
              </div>
              <span className="text-[12px] text-muted-foreground pt-6 whitespace-nowrap">{n.read_minutes} min de leitura</span>
            </article>
          ))}
        </div>

        <aside className="bg-panel border border-line rounded-[14px] p-8 self-start">
          <SectionTitle>Automobilismo</SectionTitle>
          <h2 className="font-display text-[26px] mt-2 mb-4">Próximas transmissões</h2>
          {races.length === 0 ? (
            <p className="text-[13px] text-muted-foreground py-4">Nenhuma transmissão programada.</p>
          ) : (
            races.slice(0, 4).map((ev) => <RaceRow key={ev.id} ev={ev} compact />)
          )}
          <Link to="/automobilismo" className="inline-block mt-4 text-[12px] text-bronze hover:underline">Ver grade completa</Link>
        </aside>
      </div>
    </Shell>
  );
}
