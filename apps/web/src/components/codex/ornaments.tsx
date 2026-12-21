/** Gold ornaments shared by the Royal Codex book. Pure SVG, no images. */

const GOLD = "url(#codex-gold)";

/** Gradient defs referenced by every ornament; render once per page. */
export function CodexSvgDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute">
      <defs>
        <linearGradient id="codex-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff1b8" />
          <stop offset="35%" stopColor="#e9b949" />
          <stop offset="65%" stopColor="#b7801f" />
          <stop offset="100%" stopColor="#f6d77a" />
        </linearGradient>
        <linearGradient id="codex-ink" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8a5a17" stopOpacity="0" />
          <stop offset="20%" stopColor="#8a5a17" />
          <stop offset="80%" stopColor="#8a5a17" />
          <stop offset="100%" stopColor="#8a5a17" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Filigree corner for the leather binding. Rotate with CSS for the other corners. */
export function CornerOrnament({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <path d="M2 2 H62 L54 10 H10 V54 L2 62 Z" fill={GOLD} stroke="#6b4210" strokeWidth="1" />
      <path
        d="M14 14 C40 14 52 22 58 34 C46 28 34 28 26 34 C28 26 22 20 14 22 Z M14 14 C14 40 22 52 34 58 C28 46 28 34 34 26 C26 28 20 22 22 14 Z"
        fill={GOLD}
        stroke="#6b4210"
        strokeWidth="0.8"
      />
      <circle cx="30" cy="30" r="6" fill="#8b1420" stroke={GOLD} strokeWidth="2.5" />
      <circle cx="30" cy="30" r="2" fill="#ffe7a3" />
      <path d="M62 2 C70 6 76 4 82 2 C76 8 70 10 62 10 Z M2 62 C6 70 4 76 2 82 C8 76 10 70 10 62 Z" fill={GOLD} />
    </svg>
  );
}

/** Thin ink flourish used under chapter titles and between sections. */
export function Flourish({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 20" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <path d="M4 10 H96" stroke="url(#codex-ink)" strokeWidth="1.2" />
      <path d="M144 10 H236" stroke="url(#codex-ink)" strokeWidth="1.2" />
      <path
        d="M100 10 C106 2 114 2 120 10 C126 18 134 18 140 10 C134 2 126 2 120 10 C114 18 106 18 100 10 Z"
        fill="none"
        stroke="#8a5a17"
        strokeWidth="1.2"
      />
      <path d="M120 4 L124 10 L120 16 L116 10 Z" fill="#9b1c24" />
    </svg>
  );
}

/** RAJA RANI royal emblem for the book cover. */
export function RoyalEmblem({ className = "" }: { className?: string }) {
  const petals = Array.from({ length: 16 }, (_, i) => i * 22.5);
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <g transform="translate(100 100)">
        {petals.map((a) => (
          <path
            key={a}
            d="M0 -92 C10 -80 10 -70 0 -62 C-10 -70 -10 -80 0 -92 Z"
            fill={GOLD}
            transform={`rotate(${a})`}
            opacity="0.9"
          />
        ))}
        <circle r="60" fill="#6d0d14" stroke={GOLD} strokeWidth="4" />
        <circle r="52" fill="none" stroke={GOLD} strokeWidth="1.2" strokeDasharray="2 4" />
        {/* Crown */}
        <path
          d="M-30 10 L-34 -22 L-16 -6 L0 -30 L16 -6 L34 -22 L30 10 Z"
          fill={GOLD}
          stroke="#5c3a0c"
          strokeWidth="1.2"
        />
        <rect x="-31" y="12" width="62" height="9" rx="2" fill={GOLD} stroke="#5c3a0c" strokeWidth="1" />
        <circle cx="0" cy="-33" r="4" fill="#ffe7a3" stroke="#5c3a0c" />
        <circle cx="-34" cy="-25" r="3" fill="#ffe7a3" stroke="#5c3a0c" />
        <circle cx="34" cy="-25" r="3" fill="#ffe7a3" stroke="#5c3a0c" />
        <circle cx="0" cy="-2" r="4" fill="#9b1c24" stroke="#ffe7a3" />
        <text
          y="40"
          textAnchor="middle"
          fontFamily="var(--font-cinzel), serif"
          fontWeight="700"
          fontSize="13"
          letterSpacing="2"
          fill="#ffe7a3"
        >
          RAJA RANI
        </text>
      </g>
    </svg>
  );
}
