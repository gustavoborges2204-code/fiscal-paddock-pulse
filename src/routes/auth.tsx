import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Shell } from "@/components/radar/Shell";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Entrar — Radar & Paddock" }, { name: "robots", content: "noindex" }, { name: "description", content: "Acesso autorizado às páginas administrativas do Radar & Paddock." }, { property: "og:title", content: "Entrar — Radar & Paddock" }, { property: "og:description", content: "Acesso às fontes, canais e Saúde do Radar & Paddock." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/preferencias", replace: true });
      } else {
        const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + "/preferencias" } });
        if (error) throw error;
        toast.success("Conta criada. Confirme pelo link enviado ao seu e-mail.");
        setMode("in");
      }
    } catch {
      toast.error(mode === "in" ? "E-mail ou senha incorretos." : "Não foi possível criar a conta.");
    } finally {
      setBusy(false);
    }
  };
  const input = "w-full h-11 px-3 rounded-[10px] border border-line bg-card text-[14px] outline-hidden focus:border-bronze";
  return (
    <Shell title="Entrar" subtitle="Área administrativa">
      <div className="px-4 md:px-14 pt-10 max-w-[480px]">
        <form onSubmit={submit} className="bg-card border border-line rounded-[14px] shadow-card p-6 space-y-4">
          <h1 className="font-display text-[28px]">{mode === "in" ? "Entrar" : "Criar conta"}</h1>
          <label className="block text-[12px] text-muted-foreground">E-mail<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input + " mt-1"} autoComplete="email" /></label>
          <label className="block text-[12px] text-muted-foreground">Senha<input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className={input + " mt-1"} autoComplete={mode === "in" ? "current-password" : "new-password"} /></label>
          <button type="submit" disabled={busy} className="w-full h-11 rounded-full bg-ink text-bg text-[14px] disabled:opacity-60">{busy ? "Aguarde…" : mode === "in" ? "Entrar" : "Criar conta"}</button>
          <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="w-full text-[13px] text-bronze hover:underline">{mode === "in" ? "Primeiro acesso? Criar conta" : "Já tenho conta"}</button>
        </form>
      </div>
    </Shell>
  );
}
