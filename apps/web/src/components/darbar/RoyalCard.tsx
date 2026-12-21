import type { ReactNode } from "react";
import { CardCrest, CornerFlourish } from "./ornaments";

interface RoyalCardProps {
  /** Engraved gold emblem image shown beside the heading. */
  emblem?: string;
  /** Alternative to `emblem`: an icon set in a gold medallion. */
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  /** Optional control in the heading row, e.g. the refresh medallion. */
  action?: ReactNode;
  /** Entrance stagger position. */
  index: number;
  className?: string;
  onHover?: () => void;
  children: ReactNode;
  headingId: string;
}

/** Crimson velvet card with gold filigree corners and a cusped arch crest. */
export function RoyalCard({ emblem, icon, title, subtitle, action, index, className = "", onHover, children, headingId }: RoyalCardProps) {
  return (
    <section
      className={`royal-card darbar-rise ${className}`}
      style={{ ["--i" as string]: index }}
      aria-labelledby={headingId}
      onPointerEnter={onHover}
    >
      <CardCrest className="royal-card-crest" />
      <CornerFlourish className="royal-card-corner royal-card-corner--tl" />
      <CornerFlourish className="royal-card-corner royal-card-corner--tr" />
      <CornerFlourish className="royal-card-corner royal-card-corner--bl" />
      <CornerFlourish className="royal-card-corner royal-card-corner--br" />
      <span className="royal-card-sheen" aria-hidden="true" />

      <header className="royal-card-head">
        {emblem ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={emblem} alt="" className="royal-card-emblem" width={64} height={52} />
        ) : icon ? (
          <span className="royal-card-icon" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <div className="royal-card-titles">
          <h2 id={headingId} className="royal-card-title">
            {title}
          </h2>
          {subtitle && <p className="royal-card-subtitle">{subtitle}</p>}
        </div>
        {action}
      </header>

      <div className="royal-card-body">{children}</div>
    </section>
  );
}
