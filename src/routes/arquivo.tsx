import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { Chip, EmptyState, Shell } from "@/components/radar/Shell";
import { newsQuery } from "@/lib/queries";
import { CATEGORIES, categoryLabel, fmtDay, STATE_NAMES, type NewsItem } from "@/lib/radar";

export const Route = createFileRoute("/arquivo")({
  validateSearch: zodValidator(z.object({ tema: fallback(z.string(), "todos").default("todos"), q: fallback(z.string(), "").default("") })),
  head: () => ({
    meta: [
      { title: "Arquivo — Radar & Paddock" },
      { name: "description", content: "Todas as notícias fiscais, trabalhistas, societárias, contábeis e de economia já publicadas no radar." },
      { property: "og:title", content: "Arquivo — Radar & Paddock" },
      { property: "og:description", content: "Todas as notícias já publicadas no radar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(newsQuery),
  component: Archive,
});

function Archive() {
  const { tema, q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: news } = useSuspenseQuery(newsQuery);
  const term = q.trim().toLowerCase();
  const list = news.filter(
    (n) => (tema === "todos" || n.category === tema) && (!term || `${n.title} ${n.summary}`.toLowerCase().includes(term)),
  );
  const groups = new Map<string, NewsItem[]>();
  for (const n of list) {
    const k = fmtDay(n.published_at, { weekday: "long", day: "numeric", month: "long" });
    groups.set(k, [...(groups.get(k) ?? []), n]);
  }

  return (
    <Shell title="Arquivo" subtitle={`${news.length} notícias`}>
      <div className="px-5 md:px-14 pt-5 md:pt-10 max-w-[1000px]">
        <input
          type="search"
          defaultValue={q}
          placeholder="Buscar no arquivo"
          aria-label="Buscar no arquivo"
          onChange={(e) => navigate({ search: (p) => ({ ...p, q: e.target.value }), replace: true })}
          className="w-full h-12 bg-card border border-line rounded-[14px] px-4 text-[14px] outline-hidden focus:border-bronze"
        />
        <div className="flex gap-2.5 overflow-x-auto py-4 [scrollbar-width:none]">
          <Chip active={tema === "todos"} onClick={() => navigate({ search: (p) => ({ ...p, tema: "todos" }) })}>Todos</Chip>
          {CATEGORIES.filter((c) => c.id !== "dou").map((c) => (
            <Chip key={c.id} active={tema === c.id} onClick={() => navigate({ search: (p) => ({ ...p, tema: c.id }) })}>{c.label}</Chip>
          ))}
        </div>
        {list.length === 0 && <EmptyState title="Nada encontrado" text="Nenhuma notícia com esses filtros." />}
        {[...groups.entries()].map(([day, items]) => (
          <section key={day} className="mt-6">
            <p className="text-[11px] uppercase tracking-[0.16em] text-bronze font-medium">{day}</p>
            <div className="mt-2 bg-card border border-line rounded-[14px] px-5">
              {items.map((n) => (
                <a key={n.id} href={n.url ?? "#"} target="_blank" rel="noreferrer" className="min-h-[60px] py-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-line last:border-b-0">
                  <div className="min-w-0">
                    <p className="font-display text-[18px] leading-snug">{n.title}</p>
                    <p className="text-[12px] text-muted-foreground mt-1">{STATE_NAMES[n.state]} · {categoryLabel(n.category)}{n.tax ? ` · ${n.tax}` : ""} · {n.source}</p>
                  </div>
                  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" className="text-muted-foreground"><path d="M9 6l6 6-6 6" /></svg>
                </a>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Shell>
  );
}
