import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { refreshNews } from "@/lib/radar.functions";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { Badge, Chip, EmptyState, Shell } from "@/components/radar/Shell";
import { ConfazActs } from "@/components/radar/ConfazActs";
import { newsQuery, prefsQuery } from "@/lib/queries";
import { FISCAL_FILTERS, fiscalMatches, fmtDay, fmtTime, groupConfazActs, STATE_NAMES } from "@/lib/radar";

export const Route = createFileRoute("/tributario")({
  validateSearch: zodValidator(z.object({ f: fallback(z.string(), "todos").default("todos") })),
  head: () => ({
    meta: [
      { title: "Radar Fiscal — Radar & Paddock" },
      { name: "description", content: "Notícias e normas fiscais por estado: ICMS, IBS, CBS, ISS e a Reforma Tributária em resumos práticos." },
      { property: "og:title", content: "Radar Fiscal — Radar & Paddock" },
      { property: "og:description", content: "Notícias e normas fiscais por estado em resumos práticos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(newsQuery), context.queryClient.ensureQueryData(prefsQuery)]),
  component: Fiscal,
});

function Fiscal() {
  const { f } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: news } = useSuspenseQuery(newsQuery);
  const { data: prefs } = useSuspenseQuery(prefsQuery);
  const qc = useQueryClient();
  const refresh = useServerFn(refreshNews);
  const sync = useMutation({
    mutationFn: () => refresh(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: newsQuery.queryKey });
      if (r.saved) toast.success(`${r.saved} notícia(s) nova(s) salva(s) via ${r.engine}`);
      else toast(r.errors.length ? "Nada novo agora; algumas buscas falharam" : "Nenhuma notícia nova desde a última busca");
    },
    onError: () => toast.error("Não consegui atualizar agora. Tente de novo em instantes."),
  });
  const grouped = groupConfazActs(news);
  const fiscal = grouped.filter((n) => fiscalMatches(n, "todos"));
  const list = grouped.filter((n) => fiscalMatches(n, f));
  const [lead, second, ...rest] = list;
  const now = new Date().toISOString();
  const last = news[0]?.published_at;
  const count = (id: string) => (id === "todos" ? fiscal.length : fiscal.filter((n) => fiscalMatches(n, id)).length);

  return (
    <Shell title="Radar Fiscal" subtitle={fmtDay(now)}>
      <div className="border-b border-line md:border-0">
        <div className="px-5 md:px-14 py-4 md:pt-10 flex gap-2.5 overflow-x-auto md:flex-wrap md:overflow-visible [scrollbar-width:none]">
          {FISCAL_FILTERS.map((x) => {
            const c = count(x.id);
            return (
              <Chip
                key={x.id}
                active={f === x.id}
                onClick={() => navigate({ search: { f: x.id } })}
                title={c === 0 ? "Sem notícia deste estado agora" : `${c} notícia(s)`}
                className={`md:h-9 h-11 md:text-[13px] text-[15px] px-5 ${c === 0 && f !== x.id ? "opacity-45" : ""}`}
              >
                {x.label}
              </Chip>
            );
          })}
        </div>
      </div>

      <div className="px-4 md:px-14 pt-5 md:pt-6 max-w-[1100px] space-y-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-[12px] text-muted-foreground">
          <p className="min-w-0">{sync.isPending ? "Buscando notícias e normas recentes… pode levar alguns minutos." : "Atualiza sozinho a cada 2 horas."}</p>
          <button type="button" disabled={sync.isPending} onClick={() => sync.mutate()} className="h-9 px-4 rounded-full bg-card border border-line text-bronze text-[13px] font-medium hover:border-bronze disabled:opacity-60 shrink-0">
            {sync.isPending ? "Buscando…" : "Atualizar notícias"}
          </button>
        </div>
        {!lead && <EmptyState title="Nenhuma notícia neste filtro" text="Tente outro estado ou volte para Todos. A busca por todos os estados é renovada a cada atualização." />}
        {lead && (
          <article className="relative overflow-hidden bg-card border border-line border-l-4 border-l-bronze rounded-[14px] shadow-card p-5 md:p-10">
            <div className="flex items-center justify-between">
              <Badge>{STATE_NAMES[lead.state]}{lead.tax ? ` / ${lead.tax}` : ""}</Badge>
              <span className="text-[13px] text-muted-foreground">{fmtDay(lead.published_at, { day: "numeric", month: "short", year: "numeric" })} · {lead.read_minutes} min</span>
            </div>
            <h1 className="font-display text-[30px] md:text-[36px] leading-[1.12] font-medium tracking-[-0.01em] mt-5 text-balance">
              {lead.url ? <a href={lead.url} target="_blank" rel="noreferrer" className="hover:text-bronze">{lead.title}</a> : lead.title}
            </h1>
            <div className="w-10 h-px bg-bronze my-6" />
            <ul className="space-y-3">
              {(lead.bullets.length ? lead.bullets : [lead.summary]).map((b) => (
                <li key={b} className="grid grid-cols-[14px_minmax(0,1fr)] gap-2.5 font-display text-[17px] md:text-[18px] leading-[1.45]">
                  <span className="w-1.5 h-1.5 rounded-full bg-bronze mt-[11px]" />
                  {b}
                </li>
              ))}
            </ul>
            <ConfazActs item={lead} />
          </article>
        )}
        {second && (
          <article className="bg-card border border-line rounded-[14px] p-5 md:p-8">
            <Badge tone="bronze">{STATE_NAMES[second.state]}</Badge>
            <h2 className="font-display text-[21px] md:text-[24px] leading-[1.3] mt-4">
              {second.url ? <a href={second.url} target="_blank" rel="noreferrer" className="hover:text-bronze">{second.title}</a> : second.title}
            </h2>
            <p className="text-[14px] text-muted-foreground mt-3 leading-relaxed">{second.summary}</p>
            <p className="text-[12px] text-muted-foreground mt-3">Publicado em {fmtDay(second.published_at, { day: "numeric", month: "short", year: "numeric" })} · {second.source}</p>
            <ConfazActs item={second} />
          </article>
        )}
        {rest.map((n) => n.acts?.length ? (
          <article key={n.id} className="bg-card border border-line rounded-[14px] px-4 md:px-8 py-5">
            <p className="text-[11px] text-sage font-medium">{STATE_NAMES[n.state]}{n.tax ? ` · ${n.tax}` : ""} <span className="text-muted-foreground">· {fmtDay(n.published_at, { day: "numeric", month: "short", year: "numeric" })} · {n.source}</span></p>
            <h3 className="font-display text-[20px] leading-[1.3] mt-1">{n.title}</h3>
            <ConfazActs item={n} />
          </article>
        ) : (
          <a
            key={n.id}
            href={n.url ?? "#"}
            target="_blank"
            rel="noreferrer"
            className="bg-card border border-line rounded-[14px] px-4 md:px-8 py-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 md:gap-4 hover:border-bronze/40 transition"
          >
            <div className="min-w-0">
              <p className="text-[11px] text-sage font-medium">{STATE_NAMES[n.state]}{n.tax ? ` · ${n.tax}` : ""} <span className="text-muted-foreground">· {fmtDay(n.published_at, { day: "numeric", month: "short", year: "numeric" })} · {n.source}</span></p>
              <h3 className="font-display text-[20px] leading-[1.3] mt-1">{n.title}</h3>
            </div>
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" className="text-bronze"><path d="M9 6l6 6-6 6" /></svg>
          </a>
        ))}
        <p className="text-center text-[12px] text-muted-foreground pt-4">
          Última atualização: <span className="text-ink">{last ? fmtTime(last) : "—"}</span> | Próximo envio: <span className="text-ink">{prefs.active ? prefs.send_time : "pausado"}</span>
        </p>
      </div>
    </Shell>
  );
}
