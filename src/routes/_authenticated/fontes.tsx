import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState } from 'react';
import { toast } from 'sonner';
import { Pencil, X } from 'lucide-react';
import { Shell } from '@/components/radar/Shell';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { newsSourcesQuery, healthQuery } from '@/lib/queries';
import { saveNewsSource } from '@/lib/radar.functions';
import { CATEGORIES, STATE_NAMES, STATES } from '@/lib/radar';
import type { NewsSourceDraft } from '@/lib/news-source-schema';

export const Route = createFileRoute('/_authenticated/fontes')({
  head: () => ({ meta: [
    { title: 'Fontes de notícias — Radar & Paddock' },
    { name: 'description', content: 'Gerencie fontes oficiais RSS e páginas por estado e categoria.' },
    { property: 'og:title', content: 'Fontes de notícias — Radar & Paddock' },
    { property: 'og:description', content: 'Fontes fiscais e contábeis gerenciadas pelo dono do Radar & Paddock.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }),
  loader: ({ context }) => context.isOwner ? context.queryClient.ensureQueryData(newsSourcesQuery) : undefined,
  component: Sources,
});
const input = 'h-10 px-3 rounded-lg border border-line bg-card text-[13px] outline-hidden focus:border-bronze min-w-0 w-full';
const empty: NewsSourceDraft = { name: '', url: '', kind: 'RSS', state: 'BR', category: 'tributario', active: true };
function SourceForm({ initial, onDone }: { initial: NewsSourceDraft; onDone?: () => void }) {
  const [draft, setDraft] = useState(initial);
  const saveFn = useServerFn(saveNewsSource);
  const qc = useQueryClient();
  const save = useMutation({ mutationFn: () => saveFn({ data: draft }), onSuccess: () => {
    qc.invalidateQueries({ queryKey: newsSourcesQuery.queryKey }); qc.invalidateQueries({ queryKey: healthQuery.queryKey });
    toast.success('Fonte salva'); setDraft(empty); onDone?.();
  }, onError: () => toast.error('Confira os campos e use um endereço HTTPS de fonte oficial aberta.') });
  return <form onSubmit={e => { e.preventDefault(); save.mutate(); }} className="grid gap-3 sm:grid-cols-2">
    <label className="text-[12px] text-muted-foreground">Nome<input aria-label="Nome da fonte" required minLength={2} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} className={input} /></label>
    <label className="text-[12px] text-muted-foreground">Endereço<input aria-label="Endereço da fonte" type="url" required value={draft.url} onChange={e => setDraft({ ...draft, url: e.target.value })} className={input} /></label>
    <label className="text-[12px] text-muted-foreground">Tipo<select aria-label="Tipo da fonte" value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value === 'RSS' ? 'RSS' : 'Página' })} className={input}><option>RSS</option><option>Página</option></select></label>
    <label className="text-[12px] text-muted-foreground">Estado<select aria-label="Estado da fonte" value={draft.state} onChange={e => setDraft({ ...draft, state: e.target.value as NewsSourceDraft['state'] })} className={input}><option value="BR">Federal</option>{STATES.map(state => <option key={state} value={state}>{state} — {STATE_NAMES[state]}</option>)}</select></label>
    <label className="text-[12px] text-muted-foreground">Categoria<select aria-label="Categoria da fonte" value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value })} className={input}>{CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
    <Button type="submit" disabled={save.isPending} className="self-end h-10 rounded-lg bg-bronze text-primary-foreground">{save.isPending ? 'Salvando…' : initial.id ? 'Salvar' : 'Adicionar fonte'}</Button>
  </form>;
}
function Sources() {
  const { data: sources } = useSuspenseQuery(newsSourcesQuery);
  const [editing, setEditing] = useState<string | null>(null);
  const qc = useQueryClient(); const saveFn = useServerFn(saveNewsSource);
  const toggle = useMutation({ mutationFn: (source: NewsSourceDraft) => saveFn({ data: { ...source, active: !source.active } }), onSuccess: () => { qc.invalidateQueries({ queryKey: newsSourcesQuery.queryKey }); qc.invalidateQueries({ queryKey: healthQuery.queryKey }); }, onError: () => toast.error('Não foi possível alterar a fonte.') });
  const draftOf = (s: typeof sources[number]): NewsSourceDraft => ({ ...s, kind: s.kind === 'RSS' ? 'RSS' : 'Página', state: s.state as NewsSourceDraft['state'] });
  return <Shell title="Fontes de notícias" subtitle="Radar Fiscal"><div className="px-4 md:px-14 pt-6 md:pt-10 max-w-[1100px] space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-display text-[30px] md:text-[34px]">Fontes de notícias</h1><p className="text-[13px] text-muted-foreground mt-1">{sources.filter(s => s.active).length} fontes ativas · RSS e páginas oficiais</p></div><Link to="/saude" className="text-[13px] text-bronze hover:underline">Saúde do sistema</Link></div>
    <section className="border-y border-line py-5"><h2 className="font-display text-[22px] mb-3">Adicionar fonte</h2><SourceForm initial={empty} /></section>
    <ul className="space-y-3">{sources.map(source => <li key={source.id} className="bg-card border border-line rounded-lg p-4 md:p-5">
      {editing === source.id ? <div className="space-y-3"><Button variant="ghost" size="icon" title="Cancelar edição" aria-label="Cancelar edição" onClick={() => setEditing(null)}><X /></Button><SourceForm initial={draftOf(source)} onDone={() => setEditing(null)} /></div> : <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] items-center"><div className="min-w-0"><p className="font-display text-[19px]">{source.name}</p><a href={source.url} target="_blank" rel="noreferrer" className="text-[12px] text-bronze break-all">{source.url}</a><p className="text-[12px] text-muted-foreground mt-1">{source.kind} · {source.state} · {CATEGORIES.find(c => c.id === source.category)?.label ?? source.category}</p></div><div className="flex items-center gap-2"><Button variant="outline" size="icon" title="Editar fonte" aria-label={`Editar ${source.name}`} onClick={() => setEditing(source.id)}><Pencil /></Button><span className="text-[13px] text-muted-foreground">{source.active ? 'Ativa' : 'Desativada'}</span><Switch aria-label={`Ativar ${source.name}`} checked={source.active} disabled={toggle.isPending} onCheckedChange={() => toggle.mutate(draftOf(source))} /></div></div>}
    </li>)}</ul>
  </div></Shell>;
}
