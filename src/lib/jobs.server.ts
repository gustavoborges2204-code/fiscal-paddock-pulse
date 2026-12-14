import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { collectionAlertDue, hasTwoCollectionFailures } from "./collection-rules";

const COLLECTION_ALERT_KIND = "alerta_coleta";
const COLLECTION_ALERT_RECIPIENT = "gustavoborges2204@gmail.com";

/** Alert only after two completed collection failures; monitoring never changes the collection result. */
async function maybeSendCollectionAlert() {
  const { data: runs, error } = await supabaseAdmin.from("job_runs").select("status").eq("job", "collect")
    .in("status", ["ok", "erro", "interrompido"]).not("finished_at", "is", null)
    .order("finished_at", { ascending: false }).limit(2);
  if (error) throw error;
  if (!hasTwoCollectionFailures((runs ?? []).map(run => run.status))) return;

  const { error: leaseError } = await supabaseAdmin.from("job_leases").upsert({ job: "collection-alert" });
  if (leaseError) throw leaseError;
  const release = await acquireJobLease("collection-alert");
  if (!release) return;
  try {
    const now = new Date();
    const { data: latest, error: alertError } = await supabaseAdmin.from("email_sends").select("created_at")
      .eq("kind", COLLECTION_ALERT_KIND).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (alertError) throw alertError;
    if (!collectionAlertDue(latest?.created_at ?? null, now)) return;

    const { data: reserved, error: reserveError } = await supabaseAdmin.from("email_sends").insert({
      kind: COLLECTION_ALERT_KIND, recipients: [COLLECTION_ALERT_RECIPIENT], item_count: 0,
      status: "processando", detail: "Alerta de duas falhas seguidas de coleta.",
    }).select("id").single();
    if (reserveError || !reserved) throw reserveError ?? new Error("Não foi possível registrar o alerta");
    let status = "enviado";
    let detail = "Alerta de duas falhas seguidas enviado ao dono.";
    try {
      const { sendGmail } = await import("./radar.server");
      await sendGmail([COLLECTION_ALERT_RECIPIENT], "Radar & Paddock — coleta falhou duas vezes seguidas",
        '<div style="font-family:Arial,sans-serif;color:#29251f;line-height:1.6"><h2>Coleta interrompida ou com falha duas vezes seguidas</h2><p>Confira os detalhes na página Saúde do Radar &amp; Paddock.</p><p><a href="https://fiscal-paddock-pulse.lovable.app/saude">Abrir Saúde do sistema</a></p></div>');
    } catch (e) {
      status = "erro";
      detail = e instanceof Error ? e.message : String(e);
      console.error("Collection alert failed", e);
    }
    const { error: updateError } = await supabaseAdmin.from("email_sends").update({ status, detail }).eq("id", reserved.id);
    if (updateError) throw updateError;
  } finally { await release(); }
}

async function checkCollectionAlert() {
  try { await maybeSendCollectionAlert(); }
  catch (e) { console.error("Collection alert monitoring failed", e); }
}

/** Durable single-flight lock; shared by cron, manual actions and all instances. */
export async function acquireJobLease(job: string) {
  const token = crypto.randomUUID();
  const { data, error } = await supabaseAdmin.rpc("acquire_job_lease", { p_job: job, p_token: token });
  if (error) throw error;
  if (!data) return null;
  return async () => {
    const { error: releaseError } = await supabaseAdmin.from("job_leases").update({ token: null, expires_at: null }).eq("job", job).eq("token", token);
    if (releaseError) throw releaseError;
  };
}

export async function jobPause(job: string) {
  const { data, error } = await supabaseAdmin.from("job_leases").select("paused_until, pause_reason").eq("job", job).maybeSingle();
  if (error) throw error;
  return data?.paused_until && new Date(data.paused_until).getTime() > Date.now() ? data.pause_reason : null;
}

export async function pauseJob(job: string, reason: string, hours: number) {
  const { error } = await supabaseAdmin.from("job_leases").update({ pause_reason: reason, paused_until: new Date(Date.now() + hours * 3600_000).toISOString() }).eq("job", job);
  if (error) throw error;
}

/** Records every cron invocation, including no-op, locked, exhausted and error paths. */
/** Worker background time is capped; runs killed mid-way stay "running" forever unless swept. */
export async function sweepStaleRuns(job: string, minutes = 10) {
  const cutoff = new Date(Date.now() - minutes * 60_000).toISOString();
  const { data: stale, error: readError } = await supabaseAdmin.from("job_runs").select("id,detail").eq("job", job).eq("status", "running").lt("started_at", cutoff);
  if (readError) throw readError;
  for (const run of stale ?? []) {
    const previous = run.detail && typeof run.detail === "object" && !Array.isArray(run.detail) ? run.detail : {};
    const { error } = await supabaseAdmin.from("job_runs").update({ status: "interrompido", detail: { ...previous, error: "Execução interrompida pelo servidor antes de concluir" }, finished_at: new Date().toISOString() }).eq("id", run.id).eq("status", "running");
    if (error) throw error;
  }
  if (stale?.length && job === "collect") await checkCollectionAlert();
  if (job === "collect") {
    const { error: leaseError } = await supabaseAdmin.from("job_leases").update({ token: null, expires_at: null })
      .like("job", "%collect%").lt("expires_at", new Date().toISOString());
    if (leaseError) throw leaseError;
    const { error: newsLeaseError } = await supabaseAdmin.from("job_leases").update({ token: null, expires_at: null })
      .like("job", "news-%").lt("expires_at", new Date().toISOString());
    if (newsLeaseError) throw newsLeaseError;
  }
}

export async function startJobRun(job: string) {
  await sweepStaleRuns(job);
  const { data, error } = await supabaseAdmin.from("job_runs").insert({ job }).select("id").single();
  if (error || !data) throw error ?? new Error("Não foi possível registrar a execução");
  const finish = async (status: string, detail: Json) => {
    const { error: finishError } = await supabaseAdmin.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", data.id);
    if (finishError) throw finishError;
    if (job === "collect" && (status === "erro" || status === "interrompido")) await checkCollectionAlert();
  };
  return Object.assign(finish, { progress: async (detail: Json) => {
    const { error } = await supabaseAdmin.from("job_runs").update({ detail }).eq("id", data.id).eq("status", "running");
    if (error) throw error;
  } });
}
