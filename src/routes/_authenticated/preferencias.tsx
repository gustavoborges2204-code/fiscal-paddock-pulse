import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DigestAlert } from "@/components/radar/DigestAlert";
import { Chip, Shell } from "@/components/radar/Shell";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { alertQuery, ownerPrefsQuery as prefsQuery, sendsQuery } from "@/lib/queries";
import { savePrefs, sendTestEmail } from "@/lib/radar.functions";
import { CATEGORIES, DAILY_LIMITS, defaultRecipientSections, fmtDay, fmtTime, NATIONAL, sectionsForRecipient, SEND_HOURS, STATES, type DigestSection, type Preferences } from "@/lib/radar";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/preferencias")({
  head: () => ({
    meta: [
      { title: "Preferências e Notícias — Radar & Paddock" },
      { name: "description", content: "Escolha estados, temas, quantidade de notícias, horário e destinatários do seu briefing diário." },
      { property: "og:title", content: "Preferências e Notícias — Radar & Paddock" },
      { property: "og:description", content: "Configure o briefing fiscal diário por e-mail." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => !context.isOwner ? undefined : Promise.all([context.queryClient.ensureQueryData(prefsQuery),
      context.queryClient.ensureQueryData(alertQuery), context.queryClient.ensureQueryData(sendsQuery)]),
  component: PrefsPage,
});

const card = "bg-card border border-line rounded-[14px] shadow-card p-6";
const label = "text-[12px] text-muted-foreground";
const big = "font-display text-[26px] mt-1";
const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

function PrefsPage() {
  const qc = useQueryClient();
  const { data: saved } = useSuspenseQuery(prefsQuery);
  const { data: sends } = useSuspenseQuery(sendsQuery);
  const [p, setP] = useState<Preferences>(saved);
  const [newEmail, setNewEmail] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => setP(saved), [saved]);
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);

  const saveFn = useServerFn(savePrefs);
  const testFn = useServerFn(sendTestEmail);
  const save = useMutation({
    mutationFn: (data: Preferences) => saveFn({ data }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["prefs"] });
      toast.success("Preferências salvas");
    },
    onError: () => toast.error("Não foi possível salvar. Confira os campos e tente de novo."),
  });
  const test = useMutation({
    mutationFn: async () => {
      if (dirty) await saveFn({ data: p });
      return testFn();
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["sends"] });
      qc.invalidateQueries({ queryKey: ["prefs"] });
      setPreview(r.html);
      if (r.status === "enviado") toast.success(`E-mail de teste enviado para ${r.recipients.length} destinatário(s), com ${r.itemCount} notícias`);
      else if (r.status === "sem_destinatarios") toast.error("Adicione pelo menos um destinatário para enviar.");
      else toast.error(`O e-mail não foi enviado: ${r.detail}`);
    },
    onError: () => toast.error("Não foi possível montar o e-mail de teste."),
  });

  const addEmail = () => {
    const v = newEmail.trim().toLowerCase();
    if (!z.string().email().safeParse(v).success) return toast.error("Digite um e-mail válido");
    if (p.emails.includes(v)) return setNewEmail("");
    setP({ ...p, emails: [...p.emails, v], recipient_sections: { ...p.recipient_sections, [v]: defaultRecipientSections(v) } });
    setNewEmail("");
  };
  const toggleSection = (email: string, section: DigestSection) => {
    const current = sectionsForRecipient(p, email);
    const next = current.includes(section) ? current.filter((item) => item !== section) : [...current, section];
    if (next.length) setP({ ...p, recipient_sections: { ...p.recipient_sections, [email]: next } });
  };
  const ufCount = p.states.filter((s) => s !== NATIONAL).length;
  const geoTitle = `${p.states.includes(NATIONAL) ? "Nacional" : "Só estados"}${ufCount ? ` + ${ufCount} ${ufCount === 1 ? "estado" : "estados"}` : ""}`;

  return (
    <Shell title="Preferências e Notícias" subtitle="Radar Fiscal">
      <DigestAlert />
      <div className="px-4 md:px-14 pt-6 md:pt-10 max-w-[1200px]">
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <h1 className="font-display text-[30px] md:text-[34px] mr-auto">Preferências e Notícias</h1>
          <Link to="/saude" className="h-10 px-4 rounded-full border border-line bg-card text-bronze text-[13px] inline-flex items-center hover:border-bronze">Saúde do sistema</Link>
          <button
            type="button"
            onClick={() => setP({ ...p, active: !p.active })}
            aria-pressed={p.active}
            className="h-10 px-4 rounded-full border border-line bg-card text-[13px] inline-flex items-center gap-2"
          >
            <span className={cn("w-2.5 h-2.5 rounded-full", p.active ? "bg-sage" : "bg-muted-foreground/40")} />
            {p.active ? "Alerta diário ativo" : "Alerta diário pausado"}
          </button>
          <button
            type="button"
            disabled={!dirty || save.isPending || p.categories.length === 0 || p.states.length === 0}
            onClick={() => save.mutate(p)}
            className="h-10 px-5 rounded-full bg-bronze text-white text-[13px] font-medium disabled:opacity-40"
          >
            {save.isPending ? "Salvando…" : "Salvar Alterações"}
          </button>
        </div>

        <div className="grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5">
          <section className={card}>
            <p className={label}>Categorias</p>
            <p className={big}>{p.categories.length} {p.categories.length === 1 ? "tema selecionado" : "temas selecionados"}</p>
            <div className="flex flex-wrap gap-2 mt-4">
              {CATEGORIES.map((c) => (
                <Chip key={c.id} active={p.categories.includes(c.id)} onClick={() => setP({ ...p, categories: toggle(p.categories, c.id) })}>{c.label}</Chip>
              ))}
            </div>
            {p.categories.length === 0 && <p className="text-[12px] text-destructive mt-3">Escolha pelo menos um tema.</p>}
          </section>

          <section className={card}>
            <p className={label}>Regras de Disparo</p>
            <label className="block mt-1">
              <span className="sr-only">Horário de envio</span>
              <select
                value={p.send_time}
                onChange={(e) => setP({ ...p, send_time: e.target.value })}
                className="font-display text-[26px] bg-transparent outline-hidden cursor-pointer"
              >
                {SEND_HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
              <span className="text-[12px] text-muted-foreground ml-2">horário de Brasília</span>
            </label>
            <p className="text-[12px] text-muted-foreground mt-4">Notícias por e-mail</p>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {DAILY_LIMITS.map((n) => (
                <Chip key={n} active={p.daily_limit === n} onClick={() => setP({ ...p, daily_limit: n })}>{n}</Chip>
              ))}
            </div>
          </section>

          <section className={card}>
            <p className={label}>Abrangência Geográfica</p>
            <p className={big}>{geoTitle}</p>
            <div className="mt-4">
              <Chip active={p.states.includes(NATIONAL)} onClick={() => setP({ ...p, states: toggle(p.states, NATIONAL) })}>Nacional (Federal)</Chip>
            </div>
            <div className="grid grid-cols-5 md:grid-cols-9 gap-2 mt-3">
              {STATES.map((s) => (
                <Chip key={s} active={p.states.includes(s)} onClick={() => setP({ ...p, states: toggle(p.states, s) })} className="px-0">{s}</Chip>
              ))}
            </div>
          </section>

          <section className={card}>
            <p className={label}>Destinatários</p>
            <p className={big}>{p.emails.length} {p.emails.length === 1 ? "e-mail" : "e-mails"}</p>
            <ul className="mt-4 space-y-2">
              {p.emails.map((e) => (
                <li key={e} className="px-4 py-3 rounded-[14px] border border-line text-[13px]">
                  <div className="flex items-center gap-2">
                    <span className="truncate min-w-0 flex-1">{e}</span>
                    <button type="button" aria-label={`Remover ${e}`} onClick={() => {
                      const sections = { ...p.recipient_sections };
                      delete sections[e];
                      setP({ ...p, emails: p.emails.filter((x) => x !== e), recipient_sections: sections });
                    }} className="text-muted-foreground hover:text-destructive shrink-0">×</button>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-3" aria-label={`Seções de ${e}`}>
                    <Chip active={sectionsForRecipient(p, e).includes("tributario")} onClick={() => toggleSection(e, "tributario")} className="h-8 px-3 text-[12px]">Tributário</Chip>
                    <Chip active={sectionsForRecipient(p, e).includes("automobilismo")} onClick={() => toggleSection(e, "automobilismo")} className="h-8 px-3 text-[12px]">Automobilismo</Chip>
                  </div>
                </li>
              ))}
            </ul>
            <form onSubmit={(ev) => { ev.preventDefault(); addEmail(); }} className="mt-2 h-10 px-4 rounded-full border border-dashed border-line flex items-center gap-2">
              <button type="submit" aria-label="Adicionar e-mail" className="text-bronze text-[16px]">+</button>
              <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="adicionar e-mail" type="email" className="flex-1 min-w-0 bg-transparent text-[13px] outline-hidden" />
            </form>
          </section>

          <section className={cn(card, "md:col-span-2 grid md:grid-cols-[260px_minmax(0,1fr)] gap-6")}>
            <div>
              <p className={label}>Ações</p>
              <button
                type="button"
                onClick={() => test.mutate()}
                disabled={test.isPending}
                className="mt-3 w-full h-11 rounded-full bg-ink text-bg text-[13px] font-medium disabled:opacity-60"
              >
                {test.isPending ? "Enviando e-mail…" : "Disparar E-mail Teste Agora"}
              </button>
            </div>
            <div>
              <p className={label}>Últimos envios</p>
              {sends.length === 0 ? (
                <p className="text-[13px] text-muted-foreground mt-3">Nenhum envio ainda. Dispare um teste para ver como fica.</p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {sends.map((s) => (
                    <li key={s.id} className="grid grid-cols-[10px_minmax(0,1fr)] gap-3 items-start text-[13px]">
                      <span className={cn("w-2.5 h-2.5 rounded-full mt-1", s.status === "enviado" ? "bg-sage" : s.status === "erro" || s.status === "falha_definitiva" ? "bg-destructive" : "bg-bronze")} />
                      <span>
                        <b className="font-medium">{s.kind === "test" ? "Teste" : s.kind === "reenvio" ? "Reenvio" : "Diário"}</b> · {fmtDay(s.created_at, { day: "numeric", month: "short" })} {fmtTime(s.created_at)} · {s.item_count} notícias ·{" "}
                        <span className="text-muted-foreground">{s.status === "enviado" ? "enviado" : s.status === "erro" ? "falhou no envio" : s.status === "sem_destinatarios" ? "sem destinatários" : s.status === "falha_definitiva" ? "falha definitiva (3 tentativas)" : s.status === "aguardando_dominio" ? "montado, não enviado" : s.status}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>

      <Dialog open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-[680px] p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="font-display text-[22px] font-medium">Prévia do e-mail de hoje</DialogTitle>
            <DialogDescription>
              Este é o e-mail enviado pelo seu Gmail para {p.emails.join(", ") || "seus destinatários"}.
            </DialogDescription>
          </DialogHeader>
          {preview && <iframe title="Prévia do e-mail" srcDoc={preview} sandbox="" className="w-full h-[60vh] border-t border-line" />}
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
