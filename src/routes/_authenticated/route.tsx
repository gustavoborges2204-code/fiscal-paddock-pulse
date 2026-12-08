import { createFileRoute, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Shell } from "@/components/radar/Shell";
import { isOwnerEmail } from "@/lib/owner";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { isOwner: isOwnerEmail(data.user.email) };
  },
  component: Gate,
});

function Gate() {
  const { isOwner } = Route.useRouteContext();
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (isOwner) return <Outlet />;
  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
  return (
    <Shell title="Acesso restrito" subtitle="Área administrativa">
      <div className="px-4 md:px-14 pt-10 max-w-[560px]">
        <div className="bg-card border border-line rounded-[14px] shadow-card p-6">
          <h1 className="font-display text-[28px]">Acesso restrito</h1>
          <p className="text-[13px] text-muted-foreground mt-2">Esta área é exclusiva do administrador do Radar &amp; Paddock.</p>
          <button type="button" onClick={signOut} className="mt-5 h-10 px-4 rounded-full border border-line text-[13px] text-bronze hover:border-bronze">Sair e entrar com outra conta</button>
        </div>
      </div>
    </Shell>
  );
}
