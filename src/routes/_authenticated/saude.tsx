import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Activity, CheckCircle2, ExternalLink, RefreshCw } from "lucide-react";
import { Badge, EmptyState, SectionTitle, Shell } from "@/components/radar/Shell";
import { healthQuery } from "@/lib/queries";
import { groupHealthRuns, shortHealthMessage } from "@/lib/health";
import { fmtDay, fmtTime, STATE_NAMES } from "@/lib/radar";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/saude")({
  head: () => ({
    meta: [
      { title: "Saúde do sistema — Radar & Paddock" },
      { name: "description", content: "Acompanhe coletas, envios, fontes oficiais, pausas e erros do Radar & Paddock." },
      { property: "og:title", content: "Saúde do sistema — Radar & Paddock" },
      { property: "og:description", content: "Coletas, envios, fontes e erros numa única tela." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => !context.isOwner ? undefined : context.queryClient.ensureQueryData(healthQuery),
  component: HealthPage,
});

const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown) => typeof value === "string" ? value : "";
const number = (value: unknown) => typeof value === "number" ? value : 0;
const stringList = (value: unknown) => Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
const digestEngine = (detail: string | null) => detail?.match(/Resumo: ([^.]+)/)?.[1] ?? "não informado";

const STATUS: Record<string, string> = {
  ok: "Concluída", enviado: "Enviado", ignorado: "Sem envio devido", not_due: "Fora do horário",
  running: "Em execução", processando: "Processando", erro: "Erro", falha_definitiva: "Falha definitiva",
  interrompido: "Interrompida", resultado_incerto: "Resultado incerto", em_andamento: "Em andamento", pausado: "Pausado",
};
const JOB: Record<string, string> = { collect: "Coleta de notícias e corridas", "daily-digest": "Briefing diário", "news-collect": "Pesquisa Gemini", "tomada-de-tempo": "Corridas · Tomada de Tempo" };
const card = "bg-card border border-line rounded-[14px] shadow-card p-5 md:p-6 min-w-0";

function statusTone(status: string) {
  if (["ok", "enviado", "ignorado", "not_due"].includes(status)) return "bg-sage";
  if (["erro", "falha_definitiva", "interrompido", "resultado_incerto"].includes(status)) return "bg-destructive";
  return "bg-bronze";
}

function runSummary(detail: unknown): string {
  const root = record(detail);
  if (number(root["groupedCount"])) return `Verificações fora do horário: ${number(root["groupedCount"])}`;
  const news = record(root["news"]);
  const races = record(root["races"]);
  if (root["news"] || root["races"]) return `${number(news["saved"])} notícia(s) · ${number(races["saved"])} corrida(s)`;
  if (stringList(record(root["races"])["pauses"]).length) return stringList(record(root["races"])["pauses"]).join(" · ");
  if (text(root["detail"])) return text(root["detail"]);
  if (text(root["error"])) return text(root["error"]);
  if (root["sent"] === true) return `${number(root["items"])} notícia(s) · tentativa ${number(root["attempt"])}`;
  if (text(root["reason"])) return STATUS[text(root["reason"])] ?? text(root["reason"]);
  return "Sem detalhes adicionais";
}

function HealthPage() {
  const { data } = useSuspenseQuery(healthQuery);
  const qc = useQueryClient();
  const collection = data.runs.find((r) => r.job === "collect");
  const recentStages = data.runs.filter(r => r.job === "collect" && collection && new Date(collection.started_at).getTime() - new Date(r.started_at).getTime() < 2 * 3600_000);
  const stages = [...new Map(recentStages.map(r => [text(record(r.detail)["stage"]) + number(record(r.detail)["slot"]), r] as const).reverse()).values()];
  const stageNews = stages.map(r => record(record(r.detail)["news"]));
  const readSources = stageNews.reduce((sum, n) => sum + number(n["read"]), 0);
  const failedSources = stageNews.reduce((sum, n) => sum + number(n["failed"]), 0);
  const lastSend = data.sends.find(send => ["daily", "reenvio", "test"].includes(send.kind));
  const history = groupHealthRuns(data.runs);
  const collectionDetail = record(collection?.detail);
  const news = stageNews.find(n => text(n["gemini"]) && text(n["gemini"]) !== "não consultado") ?? record(collectionDetail["news"]);
  const nvidia = stageNews.map(n => text(n["nvidia"])).find(status => status && status !== "não consultado") ?? text(record(collectionDetail["news"])["nvidia"]);
  const raceStages = ["youtube", "tomada"].map(stage => record(record(data.runs.find(r => r.job === "collect" && text(record(r.detail)["stage"]) === stage)?.detail)["races"]));
  const races = { saved: raceStages.reduce((sum, r) => sum + number(r["saved"]), 0), errors: raceStages.flatMap(r => stringList(r["errors"])) };
  const staleRunning = collection?.status === "running" && Date.now() - new Date(collection.started_at).getTime() > 10 * 60_000;
  const errors = [
    ...stageNews.flatMap(n => stringList(n["errors"])).map((e) => `Notícias · ${shortHealthMessage(e)}`),
    ...stringList(races["errors"]).map((e) => `Corridas · ${e}`),
    ...(lastSend && ["erro", "falha_definitiva", "resultado_incerto"].includes(lastSend.status) ? [`E-mail · ${lastSend.detail ?? "Falha no envio"}`] : []),
    ...(staleRunning ? ["Coleta · execução sem conclusão há mais de 10 minutos; será marcada como interrompida na próxima rotina."] : []),
  ];
  const pauseNotices = data.pauses.map((p) => `${JOB[p.job] ?? p.job} · ${shortHealthMessage(p.pause_reason ?? "Rotina pausada")} até ${p.paused_until ? `${fmtDay(p.paused_until)} ${fmtTime(p.paused_until)}` : "nova revisão"}`);
  const engine = [...new Set(stageNews.map(n => text(n["engine"])).filter(Boolean))].join(" · ") || "YouTube e fontes oficiais";

  return (
    <Shell title="Saúde do sistema" subtitle="Coletas, envios e fontes">
      <div className="px-4 md:px-14 pt-6 md:pt-10 max-w-[1240px] space-y-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="mr-auto">
            <SectionTitle>Monitoramento</SectionTitle>
            <h1 className="font-display text-[30px] md:text-[36px] mt-1">Saúde do sistema</h1>
            <p className="text-[13px] text-muted-foreground mt-1">Última coleta, último envio, fontes e falhas — sem esconder execuções interrompidas.</p>
          </div>
          <Link to="/fontes" className="h-10 inline-flex items-center px-4 text-[13px] text-bronze hover:underline">Fontes de notícias</Link>
          <Link to="/preferencias" className="h-10 inline-flex items-center px-4 text-[13px] text-bronze hover:underline">Preferências</Link>
          <button type="button" onClick={() => qc.invalidateQueries({ queryKey: healthQuery.queryKey })} className="h-10 px-4 rounded-full bg-card border border-line inline-flex items-center gap-2 text-[13px] text-bronze hover:border-bronze">
            <RefreshCw size={15} /> Atualizar painel
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <section className={card}>
            <div className="flex items-center gap-2 text-[12px] text-muted-foreground"><Activity size={15} className="text-bronze" /> Última coleta</div>
            {collection ? <>
              <p className="font-display text-[25px] mt-3">{fmtDay(collection.started_at)} · {fmtTime(collection.started_at)}</p>
              <div className="flex items-center gap-2 mt-2 text-[13px]"><span className={cn("w-2 h-2 rounded-full", statusTone(staleRunning ? "interrompido" : collection.status))} />{staleRunning ? "Sem conclusão" : STATUS[collection.status] ?? collection.status}</div>
              <p className="text-[13px] mt-4">{stageNews.reduce((sum, n) => sum + number(n["saved"]), 0)} notícia(s) · {number(races["saved"])} corrida(s)</p>
               <p className="text-[13px] mt-1">{readSources} fontes lidas com sucesso · {failedSources} com erro</p>
              <p className="text-[12px] text-muted-foreground mt-1 break-words">Fonte usada: {engine}</p>
              {text(news["gemini"]) ? <p className="text-[12px] text-muted-foreground mt-1 break-words">Gemini: {shortHealthMessage(text(news["gemini"]))}{collectionDetail["manual"] ? " · coleta manual" : ""}</p> : null}
              {nvidia ? <p className="text-[12px] text-muted-foreground mt-1 break-words">NVIDIA: {nvidia}</p> : null}
            </> : <p className="text-[13px] text-muted-foreground mt-3">Nenhuma coleta registrada ainda.</p>}
          </section>

          <section className={card}>
            <div className="flex items-center gap-2 text-[12px] text-muted-foreground"><CheckCircle2 size={15} className="text-sage" /> Último envio</div>
            {lastSend ? <>
              <p className="font-display text-[25px] mt-3">{fmtDay(lastSend.created_at)} · {fmtTime(lastSend.created_at)}</p>
              <div className="flex items-center gap-2 mt-2 text-[13px]"><span className={cn("w-2 h-2 rounded-full", statusTone(lastSend.status))} />{lastSend.kind === "test" ? "Teste" : lastSend.kind === "reenvio" ? "Reenvio" : "Diário"} · {STATUS[lastSend.status] ?? lastSend.status}</div>
              <p className="text-[13px] mt-4">{lastSend.item_count} notícia(s) no briefing</p>
              <p className="text-[12px] text-muted-foreground mt-1">IA do resumo: {digestEngine(lastSend.detail)}</p>
              <p className="text-[12px] text-muted-foreground mt-1 break-words">{lastSend.detail ?? "Sem detalhes"}</p>
            </> : <p className="text-[13px] text-muted-foreground mt-3">Nenhum envio registrado ainda.</p>}
          </section>

          <section className={card}>
            <p className="text-[12px] text-muted-foreground">Última notícia salva</p>
            {data.latestNews ? <>
              <p className="font-display text-[21px] leading-[1.25] mt-3">{data.latestNews.title}</p>
              <p className="text-[13px] text-bronze mt-3">{data.latestNews.source}</p>
              <p className="text-[12px] text-muted-foreground mt-1">Publicada em {fmtDay(data.latestNews.published_at)} · salva em {fmtDay(data.latestNews.created_at)} {fmtTime(data.latestNews.created_at)}</p>
            </> : <p className="text-[13px] text-muted-foreground mt-3">Nenhuma notícia salva ainda.</p>}
          </section>
        </div>

        <section className={cn(card, errors.length ? "border-destructive/40" : "border-sage/30")}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-[23px]">Erros e alertas</h2>
            <Badge tone={errors.length ? "bronze" : "sage"}>{errors.length ? `${errors.length} item(ns)` : "Tudo certo"}</Badge>
          </div>
          {errors.length ? <ul className="mt-4 space-y-2">{errors.map((error, i) => <li key={`${i}-${error}`} className="grid grid-cols-[8px_minmax(0,1fr)] gap-3 text-[13px] leading-relaxed"><span className="w-2 h-2 rounded-full bg-destructive mt-1.5" /><span className="break-words">{error}</span></li>)}</ul> : <p className="text-[13px] text-muted-foreground mt-3">Nenhum erro na última coleta e no último envio.</p>}
          {pauseNotices.length ? <ul className="mt-4 space-y-2 border-t border-line pt-4">{pauseNotices.map((notice) => <li key={notice} className="grid grid-cols-[8px_minmax(0,1fr)] gap-3 text-[13px] leading-relaxed"><span className="w-2 h-2 rounded-full bg-bronze mt-1.5" /><span className="break-words">{notice}</span></li>)}</ul> : null}
        </section>

        <section className={card}>
          <div className="flex flex-wrap items-end gap-2">
            <div className="mr-auto"><SectionTitle>Sem IA na leitura</SectionTitle><h2 className="font-display text-[23px] mt-1">Fontes oficiais fixas</h2></div>
            <p className="text-[12px] text-muted-foreground">{data.sources.filter((s) => s.kind === "RSS").length} RSS · {data.sources.filter((s) => s.kind === "Página").length} páginas</p>
          </div>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-5">
            {data.sources.map((source) => <li key={`${source.kind}-${source.url}`} className="border border-line rounded-[10px] p-3 min-w-0">
              <div className="flex items-center gap-2"><Badge tone={source.kind === "RSS" ? "sage" : "bronze"}>{source.kind}</Badge><span className="text-[11px] text-muted-foreground">{STATE_NAMES[source.state] ?? source.state} · {source.via}</span></div>
              <a href={source.url} target="_blank" rel="noreferrer" className="mt-2 flex items-start gap-1.5 text-[13px] font-medium hover:text-bronze"><span className="min-w-0 break-words">{source.name}</span><ExternalLink size={13} className="shrink-0 mt-0.5" /></a>
              {source.needs_review ? <p className="text-[12px] text-bronze mt-2">precisa de revisão · {source.pause_reason ?? "edite a fonte para tentar novamente"}</p> : !source.active ? <p className="text-[12px] text-muted-foreground mt-2">desativada · {source.pause_reason ?? "não ativada"}</p> : source.paused_until ? <p className="text-[12px] text-bronze mt-2">pausada até {fmtTime(source.paused_until)}</p> : null}
              {source.last_note ? <p className="text-[11px] text-muted-foreground mt-2">{source.last_note}</p> : null}
              <p className="text-[11px] text-muted-foreground mt-2">Última notícia salva: {source.last_saved_at ? `${fmtDay(source.last_saved_at)} ${fmtTime(source.last_saved_at)}` : "nunca"}</p>
            </li>)}
          </ul>
          <p className="text-[12px] text-muted-foreground mt-4">Fontes nacionais são lidas a cada 2 horas. Estados e DF são lidos à meia-noite de Brasília, em grupos de até quatro e 15 segundos por fonte. Pesquisa Gemini: 06:30. Corridas: uma vez ao dia.</p>
        </section>

        <section className={card}>
          <h2 className="font-display text-[23px]">Histórico de execuções</h2>
          {data.runs.length === 0 ? <div className="mt-4"><EmptyState title="Sem execuções" text="As próximas rotinas automáticas aparecerão aqui." /></div> : <ul className="mt-4 divide-y divide-line">
            {history.slice(0, 16).map((run) => <li key={run.id} className="py-3 grid gap-2 md:grid-cols-[minmax(0,1.2fr)_150px_130px_minmax(0,1.5fr)] md:items-center text-[12px]">
              <span className="font-medium text-[13px]">{JOB[run.job] ?? run.job}</span>
              <span className="text-muted-foreground">{fmtDay(run.started_at, { day: "2-digit", month: "2-digit" })} · {fmtTime(run.started_at)}</span>
              <span className="inline-flex items-center gap-2"><span className={cn("w-2 h-2 rounded-full", statusTone(run.status))} />{STATUS[run.status] ?? run.status}</span>
              <span className="text-muted-foreground break-words">{runSummary(run.detail)}</span>
            </li>)}
          </ul>}
        </section>
        <p className="text-center text-[11px] text-muted-foreground">Painel atualizado em {fmtDay(data.generatedAt)} às {fmtTime(data.generatedAt)} (Brasília).</p>
      </div>
    </Shell>
  );
}
