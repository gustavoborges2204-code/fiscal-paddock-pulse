import type { NewsItem } from "@/lib/radar";

/** Expandable links preserve every individual act inside a grouped CONFAZ card. */
export function ConfazActs({ item }: { item: NewsItem }) {
  if (!item.acts?.length) return null;
  return (
    <details className="mt-4 border-t border-line pt-3">
      <summary className="cursor-pointer text-[13px] text-bronze font-medium">Ver {item.acts.length} atos em ordem numérica</summary>
      <ol className="mt-3 space-y-2">
        {item.acts.map(act => (
          <li key={act.id} className="text-[13px] leading-relaxed">
            {act.url ? <a href={act.url} target="_blank" rel="noreferrer" className="hover:text-bronze hover:underline">{act.title}</a> : act.title}
          </li>
        ))}
      </ol>
    </details>
  );
}
