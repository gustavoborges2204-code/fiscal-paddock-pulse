import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";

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
  if (job === "collect") {
    const { error: leaseError } = await supabaseAdmin.from("job_leases").update({ token: null, expires_at: null })
      .like("job", "%collect%").lt("expires_at", new Date().toISOString());
    if (leaseError) throw leaseError;
  }
}

export async function startJobRun(job: string) {
  await sweepStaleRuns(job);
  const { data, error } = await supabaseAdmin.from("job_runs").insert({ job }).select("id").single();
  if (error || !data) throw error ?? new Error("Não foi possível registrar a execução");
  const finish = async (status: string, detail: Json) => {
    const { error: finishError } = await supabaseAdmin.from("job_runs").update({ status, detail, finished_at: new Date().toISOString() }).eq("id", data.id);
    if (finishError) throw finishError;
  };
  return Object.assign(finish, { progress: async (detail: Json) => {
    const { error } = await supabaseAdmin.from("job_runs").update({ detail }).eq("id", data.id).eq("status", "running");
    if (error) throw error;
  } });
}
