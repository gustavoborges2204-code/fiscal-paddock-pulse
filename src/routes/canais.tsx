import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Shell } from "@/components/radar/Shell";
import { racesQuery, sourcesQuery } from "@/lib/queries";
import { saveSource } from "@/lib/radar.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/canais")({
  head: () => ({
    meta: [
      { title: "Canais do YouTube — Radar & Paddock" },
      { name: "description", content: "Edite, ative ou desative os canais do YouTube usados na grade de automobilismo." },
      { property: "og:title", content: "Canais do YouTube — Radar & Paddock" },
      { property: "og:description", content: "Gerencie as fontes da grade de automobilismo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(sourcesQuery),
  component: Channels,
});

type Draft = { id?: string; name: string; search_query: string; modality: "real" | "virtual"; active: boolean };
const input = "h-10 px-4 rounded-full border border-line bg-card text-[13px] outline-hidden focus:border-bronze min-w-0";

function SourceForm({ initial, onDone }: { initial: Draft; onDone?: () => void }) {
  const qc = useQueryClient();
  const saveFn = useServerFn(saveSource);
  const [d, setD] = useState<Draft>(initial);
  const save = useMutation({
    mutationFn: (data: Draft) => saveFn({ data }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: sourcesQuery.queryKey });
      qc.invalidateQueries({ queryKey: racesQuery.queryKey });
      toast.success(initial.id ? "Canal salvo" : "Canal adicionado");
      onDone?.();
    },
    onError: () => toast.error("Confira o nome e o link do canal."),
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(d); }} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto_auto] items-center">
      <input aria-label="Nome do canal" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Nome" className={input} />
      <input aria-label="Link ou @ do canal" value={d.search_query} onChange={(e) => setD({ ...d, search_query: e.target.value })} placeholder="@canal ou nome para busca" className={input} />
      <select aria-label="Modalidade" value={d.modality} onChange={(e) => setD({ ...d, modality: e.target.value as Draft["modality"] })} className={input}>
        <option value="real">Real</option>
        <option value="virtual">Virtual</option>
      </select>
      <button type="submit" disabled={save.isPending} className="h-10 px-5 rounded-full bg-bronze text-white text-[13px] font-medium disabled:opacity-60">
        {save.isPending ? "Salvando…" : initial.id ? "Salvar" : "Adicionar"}
      </button>
    </form>
  );
}

function Channels() {
  const { data: sources } = useSuspenseQuery(sourcesQuery);
  const qc = useQueryClient();
  const saveFn = useServerFn(saveSource);
  const [editing, setEditing] = useState<string | null>(null);
  const toggle = useMutation({
    mutationFn: (s: Draft) => saveFn({ data: { ...s, active: !s.active } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: sourcesQuery.queryKey });
      qc.invalidateQueries({ queryKey: racesQuery.queryKey });
    },
    onError: () => toast.error("Não foi possível mudar o canal agora."),
  });
  const activeCount = sources.filter((s) => s.active).length;

  return (
    <Shell title="Canais do YouTube" subtitle="Grade Automobilismo">
      <div className="px-4 md:px-14 pt-6 md:pt-10 max-w-[1100px] space-y-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[30px] md:text-[34px]">Canais do YouTube</h1>
            <p className="text-[13px] text-muted-foreground mt-1">{activeCount} de {sources.length} ativos. Canais desativados saem da grade e não são mais buscados.</p>
          </div>
          <Link to="/automobilismo" search={{ tipo: "todas" }} className="text-[13px] text-bronze hover:underline shrink-0">Voltar à grade</Link>
        </div>

        <section className="bg-card border border-line rounded-[14px] shadow-card p-5">
          <p className="text-[12px] text-muted-foreground mb-3">Adicionar canal</p>
          <SourceForm key={sources.length} initial={{ name: "", search_query: "", modality: "real", active: true }} />
        </section>

        <ul className="space-y-3">
          {sources.map((s) => (
            <li key={s.id} className={cn("bg-card border border-line rounded-[14px] p-4 md:p-5", !s.active && "opacity-60")}>
              {editing === s.id ? (
                <SourceForm initial={{ id: s.id, name: s.name, search_query: s.search_query, modality: s.modality === "virtual" ? "virtual" : "real", active: s.active }} onDone={() => setEditing(null)} />
              ) : (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center">
                  <div className="min-w-0">
                    <p className="font-display text-[19px] truncate">{s.name}</p>
                    <p className="text-[12px] text-muted-foreground truncate">{s.search_query} · {s.modality === "virtual" ? "Virtual" : "Real"}{s.channel_id ? "" : " · canal ainda não localizado"}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" onClick={() => setEditing(s.id)} className="h-9 px-4 rounded-full border border-line text-[13px] hover:border-bronze">Editar</button>
                    <button
                      type="button"
                      aria-pressed={s.active}
                      aria-label={`${s.active ? "Desativar" : "Ativar"} ${s.name}`}
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate({ id: s.id, name: s.name, search_query: s.search_query, modality: s.modality === "virtual" ? "virtual" : "real", active: s.active })}
                      className="h-9 px-4 rounded-full border border-line text-[13px] inline-flex items-center gap-2"
                    >
                      <span className={cn("w-2.5 h-2.5 rounded-full", s.active ? "bg-sage" : "bg-muted-foreground/40")} />
                      {s.active ? "Ativo" : "Desativado"}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}
