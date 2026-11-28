/** Simplified crest drawn for small sizes: shield, checkered band, radar arcs and a curved track line. */
export function Emblem({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 1.5 29 5.5v10.2c0 7.2-5.3 12.4-13 14.8C8.3 28.1 3 22.9 3 15.7V5.5z" fill="var(--foreground)" />
      <path d="M16 3.6 27 7v8.7c0 6-4.4 10.5-11 12.7C9.4 26.2 5 21.7 5 15.7V7z" fill="var(--background)" />
      <clipPath id="emb-top"><path d="M16 3.6 27 7v4.4H5V7z" /></clipPath>
      <g clipPath="url(#emb-top)" fill="var(--foreground)">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={i} x={5 + i * 4} y={i % 2 ? 3 : 7.4} width="4" height="4.4" />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={`b${i}`} x={5 + i * 4} y={i % 2 ? 7.4 : 3} width="4" height="4.4" fill="var(--background)" />
        ))}
      </g>
      <path d="M9 21a7 7 0 0 1 14 0" fill="none" stroke="var(--sage)" strokeWidth="2" strokeLinecap="round" />
      <path d="M12.5 21a3.5 3.5 0 0 1 7 0" fill="none" stroke="var(--sage)" strokeWidth="2" strokeLinecap="round" />
      <path d="M6.5 25.5C11 23 14 25.5 17 21.5S23 15 26 15.5" fill="none" stroke="var(--bronze)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="16" cy="21" r="1.4" fill="var(--bronze)" />
    </svg>
  );
}
