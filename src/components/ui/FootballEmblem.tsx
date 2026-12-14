/** Icona pallone geometrico del prototipo, riutilizzata in header e login. */
export function FootballEmblem({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="15" stroke="currentColor" strokeWidth="2" className="opacity-90" />
      <polygon
        points="18,10 24.5,14.8 22,22.5 14,22.5 11.5,14.8"
        fill="currentColor"
        fillOpacity="0.25"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <line x1="18" y1="3" x2="18" y2="10" stroke="currentColor" strokeWidth="1.8" />
      <line x1="32.2" y1="13.4" x2="24.5" y2="14.8" stroke="currentColor" strokeWidth="1.8" />
      <line x1="26.8" y1="30.1" x2="22" y2="22.5" stroke="currentColor" strokeWidth="1.8" />
      <line x1="9.2" y1="30.1" x2="14" y2="22.5" stroke="currentColor" strokeWidth="1.8" />
      <line x1="3.8" y1="13.4" x2="11.5" y2="14.8" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
