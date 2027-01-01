export function AwardLaurel({
  className,
  flip = false,
}: {
  className?: string;
  flip?: boolean;
}) {
  const leaves = [
    [18, 10, -28],
    [14, 18, -18],
    [12, 27, -8],
    [12, 36, 4],
    [14, 45, 16],
    [18, 53, 28],
    [24, 60, 40],
  ] as const;

  return (
    <svg
      viewBox="0 0 48 72"
      className={className}
      aria-hidden="true"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <path
        d="M30 66c-12-10-18-24-16-40 1-10 8-18 16-22"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {leaves.map(([x, y, rotate]) => (
        <ellipse
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          rx="4.2"
          ry="8.4"
          fill="currentColor"
          transform={`rotate(${rotate} ${x} ${y})`}
        />
      ))}
    </svg>
  );
}

export function AwardTrophy({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 112" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="award-trophy-gold" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="45%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <path
        d="M28 18h40c0 18-6 30-20 36-14-6-20-18-20-36Z"
        fill="url(#award-trophy-gold)"
      />
      <path
        d="M28 22H16c0 14 6 22 16 24"
        fill="none"
        stroke="#fbbf24"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M68 22h12c0 14-6 22-16 24"
        fill="none"
        stroke="#fbbf24"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <rect x="42" y="52" width="12" height="16" rx="2" fill="#d97706" />
      <path d="M30 78h36l-4 10H34l-4-10Z" fill="url(#award-trophy-gold)" />
      <rect x="26" y="88" width="44" height="8" rx="2" fill="#b45309" />
      <circle cx="48" cy="34" r="11" fill="#111827" />
      <path
        d="M48 24.5 52.2 31l7.3.8-5.4 4.8 1.5 7.2L48 40.6 40.4 43.8l1.5-7.2-5.4-4.8 7.3-.8L48 24.5Z"
        fill="#fbbf24"
      />
    </svg>
  );
}

export function AwardFootball({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#f8fafc" stroke="#d97706" strokeWidth="2" />
      <path
        d="M16 8.2 20.4 11.4 18.8 16.6h-5.6L11.6 11.4 16 8.2Z"
        fill="#111827"
      />
      <path d="M11.6 11.4 7.2 13.2 8.8 18.4 13.2 16.6 11.6 11.4Z" fill="#1f2937" />
      <path d="M20.4 11.4 24.8 13.2 23.2 18.4 18.8 16.6 20.4 11.4Z" fill="#1f2937" />
      <path d="M13.2 16.6 11.4 22.2 16 25.4 20.6 22.2 18.8 16.6h-5.6Z" fill="#111827" />
    </svg>
  );
}
