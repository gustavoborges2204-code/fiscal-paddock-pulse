import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { alertQuery } from "@/lib/queries";
import { resendDigest } from "@/lib/radar.functions";
import { fmtTime } from "@/lib/radar";

/** Shows today's definitive daily e-mail failure with a manual resend button. */
export function DigestAlert() {
  const { data: alert } = useSuspenseQuery(alertQuery);
  const qc = useQueryClient();
  const resendFn = useServerFn(resendDigest);
  const resend = useMutation({
    mutationFn: () => resendFn(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: alertQuery.queryKey });
      qc.invalidateQueries({ queryKey: ["sends"] });
      qc.invalidateQueries({ queryKey: ["prefs"] });
      if (r.status === "enviado") toast.success(`Briefing reenviado para ${r.recipients.length} destinatário(s)`);
      else toast.error(`O reenvio falhou: ${r.detail}`);
    },
    onError: () => toast.error("Não foi possível reenviar agora. Tente de novo em instantes."),
  });
  if (!alert) return null;
  return (
    <div role="alert" className="mx-4 md:mx-14 mt-5 bg-card border border-destructive/40 border-l-4 border-l-destructive rounded-[14px] p-4 md:p-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <p className="font-display text-[18px]">O briefing de hoje não foi enviado</p>
        <p className="text-[13px] text-muted-foreground mt-1 break-words">
          {alert.attempts} tentativa(s); a última às {fmtTime(alert.at)}. Erro: {alert.detail}
        </p>
      </div>
      <Button type="button" disabled={resend.isPending} onClick={() => resend.mutate()} className="h-10 px-5 rounded-full bg-bronze text-primary-foreground text-[13px] font-medium disabled:opacity-60 shrink-0">
        {resend.isPending ? "Reenviando…" : "Reenviar agora"}
      </Button>
    </div>
  );
}
