import { useId, type SVGProps } from "react";

/**
 * Inline SVG ornaments for the Royal Darbar: gold filigree, the jewelled crown,
 * and the small engraved icons used on the medallion buttons.
 * Every gradient id is made unique per instance with useId().
 */

function GoldStops() {
  return (
    <>
      <stop offset="0" stopColor="#FFF0B3" />
      <stop offset="0.5" stopColor="#D9A441" />
      <stop offset="1" stopColor="#8F5E17" />
    </>
  );
}

/** Mughal-style filigree for one card corner (top-left); rotate it for the others. */
export function CornerFlourish(props: SVGProps<SVGSVGElement>) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id={`cf${id}`} x1="0" y1="0" x2="1" y2="1">
          <GoldStops />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#cf${id})`} strokeLinecap="round" strokeLinejoin="round">
        {/* Outer scalloped bracket */}
        <path strokeWidth="2.4" d="M5 72 V30 Q5 18 12 12 Q18 5 30 5 H72" />
        <path strokeWidth="1.2" d="M11 66 V32 Q11 22 17 17 Q22 11 32 11 H66" opacity="0.85" />
        {/* Scroll curls */}
        <path strokeWidth="2" d="M20 46 C14 40 16 30 24 30 C30 30 31 38 26 39" />
        <path strokeWidth="2" d="M46 20 C40 14 30 16 30 24 C30 30 38 31 39 26" />
        <path strokeWidth="1.4" d="M24 30 C26 24 30 21 34 20" />
        {/* Trailing tendrils along each edge */}
        <path strokeWidth="1.3" d="M11 50 C16 54 15 60 11 62" opacity="0.8" />
        <path strokeWidth="1.3" d="M50 11 C54 16 60 15 62 11" opacity="0.8" />
      </g>
      {/* Lotus bud and ruby at the corner */}
      <path d="M19 19 l6 -7 l6 7 l-6 7z" fill={`url(#cf${id})`} transform="translate(-3 -3)" />
      <circle cx="22" cy="22" r="2.6" fill="#B3141F" stroke="#FFE6A0" strokeWidth="0.8" />
    </svg>
  );
}

/** Cusped Mughal arch crest that sits on the top edge of every card. */
export function CardCrest(props: SVGProps<SVGSVGElement>) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 30" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id={`cc${id}`} x1="0" y1="0" x2="0" y2="1">
          <GoldStops />
        </linearGradient>
      </defs>
      <path
        d="M2 28 H34 C40 28 42 22 48 20 C52 12 56 6 60 2 C64 6 68 12 72 20 C78 22 80 28 86 28 H118"
        fill="#3A0A0E"
        stroke={`url(#cc${id})`}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="60" cy="17" r="3.4" fill="#B3141F" stroke="#FFE6A0" strokeWidth="1" />
      <circle cx="44" cy="25" r="1.6" fill={`url(#cc${id})`} />
      <circle cx="76" cy="25" r="1.6" fill={`url(#cc${id})`} />
    </svg>
  );
}

/** Jewel-studded red-and-gold royal crown. */
export function RoyalCrown(props: SVGProps<SVGSVGElement>) {
  const id = useId().replace(/:/g, "");
  const g = `url(#rc${id})`;
  return (
    <svg viewBox="0 0 140 96" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id={`rc${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF4C2" />
          <stop offset="0.45" stopColor="#E3B04B" />
          <stop offset="1" stopColor="#7D5315" />
        </linearGradient>
        <radialGradient id={`rv${id}`} cx="0.5" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#D8303C" />
          <stop offset="1" stopColor="#5C0F14" />
        </radialGradient>
        <radialGradient id={`rj${id}`} cx="0.35" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#FF8A8A" />
          <stop offset="0.5" stopColor="#C0141F" />
          <stop offset="1" stopColor="#5A0409" />
        </radialGradient>
        <radialGradient id={`re${id}`} cx="0.35" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#9BF5C4" />
          <stop offset="0.55" stopColor="#13824A" />
          <stop offset="1" stopColor="#063A20" />
        </radialGradient>
      </defs>
      {/* Velvet cap */}
      <path d="M30 62 C30 30 50 20 70 20 C90 20 110 30 110 62 Z" fill={`url(#rv${id})`} />
      {/* Arches */}
      <g fill="none" stroke={g} strokeWidth="4" strokeLinecap="round">
        <path d="M24 64 C26 36 46 24 70 22" />
        <path d="M116 64 C114 36 94 24 70 22" />
        <path d="M48 64 C50 40 58 28 70 22" />
        <path d="M92 64 C90 40 82 28 70 22" />
      </g>
      {/* Pearls along the arches */}
      {[
        [30, 46], [38, 34], [50, 27], [110, 46], [102, 34], [90, 27], [53, 46], [87, 46],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="2.3" fill="#FFF7E0" stroke="#C99A3C" strokeWidth="0.6" />
      ))}
      {/* Orb and cross */}
      <circle cx="70" cy="16" r="6" fill={g} />
      <path d="M70 0 V12 M64 5.5 H76" stroke={g} strokeWidth="3.4" strokeLinecap="round" />
      {/* Band */}
      <rect x="20" y="62" width="100" height="20" rx="4" fill={g} stroke="#5E3B0C" strokeWidth="1" />
      <rect x="20" y="62" width="100" height="4" rx="2" fill="#FFF4C2" opacity="0.55" />
      <ellipse cx="70" cy="72" rx="7" ry="6" fill={`url(#rj${id})`} stroke="#FFE6A0" strokeWidth="1" />
      <ellipse cx="45" cy="72" rx="4.6" ry="4.2" fill={`url(#re${id})`} stroke="#FFE6A0" strokeWidth="0.8" />
      <ellipse cx="95" cy="72" rx="4.6" ry="4.2" fill={`url(#re${id})`} stroke="#FFE6A0" strokeWidth="0.8" />
      <circle cx="29" cy="72" r="3" fill={`url(#rj${id})`} />
      <circle cx="111" cy="72" r="3" fill={`url(#rj${id})`} />
      {/* Fleur points on the band */}
      {[24, 48, 70, 92, 116].map((x, i) => (
        <path key={i} d={`M${x - 5} 62 L${x} ${i === 2 ? 50 : 54} L${x + 5} 62 Z`} fill={g} />
      ))}
      <rect x="18" y="82" width="104" height="5" rx="2.5" fill="#7D5315" />
    </svg>
  );
}

/** Royal turban (pagri) with a plume and jewel, for the profile medallion. */
export function TurbanIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M6 18 C6 10 11 7 16 7 C21 7 26 10 26 18" />
      <path d="M6 18 C10 15 22 15 26 18 C24 21 8 21 6 18 Z" />
      <path d="M9 13 C13 15 19 15 23 12" />
      <path d="M16 7 C16 4 18 2 21 2 C19 4 18 6 18 8" />
      <circle cx="16" cy="11.5" r="1.6" fill="currentColor" />
      <path d="M11 21 C11 26 13 29 16 29 C19 29 21 26 21 21" opacity="0.7" />
    </svg>
  );
}

/** Brass herald's trumpet with banner, for the sound medallion. */
export function TrumpetIcon({ muted, ...props }: SVGProps<SVGSVGElement> & { muted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M4 14 H8 L20 8 V24 L8 18 H4 Z" />
      <path d="M20 8 C24 10 27 11 28 11 V21 C27 21 24 22 20 24" />
      <path d="M9 18 L10 24 H13 L12 19.5" />
      {muted ? (
        <path d="M5 27 L27 5" strokeWidth="2.2" />
      ) : (
        <>
          <path d="M29.5 9 C30.6 11 30.6 21 29.5 23" opacity="0.7" />
        </>
      )}
    </svg>
  );
}

/** Rotating gold mandala/compass ring used for queueing and loading states. */
export function MandalaRing(props: SVGProps<SVGSVGElement>) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id={`mr${id}`} x1="0" y1="0" x2="1" y2="1">
          <GoldStops />
        </linearGradient>
      </defs>
      <g className="darbar-mandala-spin" style={{ transformOrigin: "24px 24px" }} fill="none" stroke={`url(#mr${id})`}>
        <circle cx="24" cy="24" r="20" strokeWidth="1.6" strokeDasharray="4 3" />
        <circle cx="24" cy="24" r="14" strokeWidth="1.2" />
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            d="M24 6 C27 12 27 15 24 18 C21 15 21 12 24 6 Z"
            strokeWidth="1.2"
            transform={`rotate(${i * 45} 24 24)`}
          />
        ))}
      </g>
      <circle cx="24" cy="24" r="3.4" fill="#B3141F" stroke="#FFE6A0" strokeWidth="0.8" />
    </svg>
  );
}
