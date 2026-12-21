/** ✓ que se desenha ao aparecer. Decorativo: o texto ao lado diz o que aconteceu. */
export function Visto({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
      className={`visto inline-block w-4 h-4 shrink-0 ${className}`}>
      <path d="M3 8.5 6.5 12 13 4.5" pathLength={1} />
    </svg>
  );
}
