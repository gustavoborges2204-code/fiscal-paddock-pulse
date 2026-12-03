import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Records one scheduled job execution and returns a finisher that stores its outcome. */
export async function startJobRun(job: string) {
  const { data } = await supabaseAdmin.from("job_runs").insert({ job }).select("id").single();
  const id = data?.id;
  return async (status: string, detail: unknown) => {
    if (!id) return;
    await supabaseAdmin.from("job_runs").update({ status, detail: JSON.parse(JSON.stringify(detail ?? null)), finished_at: new Date().toISOString() }).eq("id", id);
  };
}
