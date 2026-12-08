import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import logo from "@/assets/logo-crest.png";
import { Emblem } from "./Emblem";
import { useIsOwner } from "@/hooks/use-owner";

const NAV = [
  { to: "/", label: "Edição de hoje", tab: "Hoje" },
  { to: "/tributario", label: "Tributário", tab: "Fiscal" },
  { to: "/automobilismo", label: "Automobilismo", tab: "Paddock" },
  { to: "/arquivo", label: "Arquivo", tab: "Arquivo" },
] as const;
const DESKTOP_NAV = [...NAV, { to: "/saude", label: "Saúde" }] as const;

export function Brand({ size = "lg" }: { size?: "lg" | "sm" }) {
  return (
    <Link to="/" className={cn("flex items-center gap-2.5 font-display font-medium tracking-tight whitespace-nowrap", size === "lg" ? "text-[24px]" : "text-[20px]")}>
      {size === "lg" ? <img src={logo} alt="" width={34} height={34} className="shrink-0 drop-shadow-sm" /> : <Emblem size={30} className="shrink-0" />}
      <span>Radar <span className="italic text-bronze">&amp;</span> Paddock</span>
    </Link>
  );
}

export function Shell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  const owner = useIsOwner();
  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col">
      {/* Desktop header */}
      <header className="hidden md:block sticky top-0 z-20 bg-bg/95 backdrop-blur-sm border-b border-line">
        <div className="px-14 h-[68px] flex items-center gap-10">
          <Brand />
          <nav className="flex gap-6 h-full text-[13px]">
            {(owner ? DESKTOP_NAV : NAV).map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: n.to === "/" }}
                className="h-full flex items-center border-b-2 border-transparent text-muted-foreground hover:text-ink transition-colors"
                activeProps={{ className: "!border-bronze !text-ink font-medium" }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <div className="text-right">
              <p className="text-[13px] font-medium">{title}</p>
              <p className="text-[11px] text-muted-foreground">{subtitle}</p>
            </div>
            {owner && <Link
              to="/preferencias"
              aria-label="Preferências"
              className="w-9 h-9 rounded-full bg-panel ring-1 ring-line grid place-items-center font-display text-[15px] font-medium text-bronze hover:ring-bronze transition"
            >
              GB
            </Link>}
          </div>
        </div>
        <div className="race-stripe" aria-hidden="true" />
      </header>

      {/* Mobile header */}
      <header className="md:hidden sticky top-0 z-20 bg-bg/95 backdrop-blur-sm border-b border-line">
        <div className="px-4 h-[60px] grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <Brand size="sm" />
          <div className="min-w-0 text-right">
            <p className="text-[13px] font-medium truncate">{title}</p>
            <p className="text-[11px] text-muted-foreground truncate">{subtitle}</p>
          </div>
          {owner ? <Link to="/preferencias" aria-label="Preferências e alertas" className="w-11 h-11 -mr-2 shrink-0 rounded-full grid place-items-center text-ink">
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
          </Link> : <span className="w-11 h-11 -mr-2" aria-hidden="true" />}
        </div>
        <div className="race-stripe" aria-hidden="true" />
      </header>

      <main className="flex-1 pb-32 md:pb-12">{children}</main>
      {footer}

      {/* Mobile floating tabs */}
      <nav className="md:hidden fixed bottom-4 inset-x-3 z-30 bg-card/95 backdrop-blur-sm border border-line rounded-full shadow-card p-1.5 grid grid-cols-4 gap-1 overflow-hidden">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === "/" }}
            className="relative h-11 rounded-full grid place-items-center text-[13px] text-muted-foreground after:absolute after:bottom-1 after:h-[3px] after:w-4 after:rounded-full after:bg-transparent"
            activeProps={{ className: "!bg-panel !text-ink font-medium after:!bg-bronze" }}
          >
            {n.tab}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function Chip({ active, children, ...rest }: { active?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...rest}
      className={cn(
        "h-9 px-4 rounded-full border text-[13px] whitespace-nowrap transition-colors",
        active ? "bg-ink text-bg border-ink" : "bg-card border-line text-muted-foreground hover:text-ink",
        rest.className,
      )}
    >
      {children}
    </button>
  );
}

export function Badge({ tone = "sage", children }: { tone?: "sage" | "bronze"; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center text-[11px] font-medium px-2.5 py-1 rounded-full", tone === "sage" ? "text-sage bg-sage/10" : "text-bronze bg-bronze/10")}>
      {children}
    </span>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <p className="text-[11px] uppercase tracking-[0.16em] text-bronze font-medium">{children}</p>;
}

export function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4M16 3v4M4 10h16M12 13v4M10 15h4" />
    </svg>
  );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="bg-card border border-dashed border-line border-l-4 border-l-bronze/60 rounded-[14px] p-6 md:p-8 text-center">
      <p className="font-display text-[20px]">{title}</p>
      <p className="text-[13px] text-muted-foreground mt-2">{text}</p>
    </div>
  );
}
