import type { ReactNode } from "react";
import { X } from "lucide-react";
import { CardCrest, CornerFlourish } from "./ornaments";

/** Puts a card behind a small square tile that opens it, for screens where the cards would be stacked. */
export interface CardFold {
  open: boolean;
  onToggle: () => void;
  /** Short name on the tile; the open card carries the full title. */
  label: string;
  /** News worth seeing while the card is closed, e.g. "1 of 5". */
  badge?: string;
}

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
  fold?: CardFold;
}

/** Crimson velvet card with gold filigree corners and a cusped arch crest. */
export function RoyalCard({ emblem, icon, title, subtitle, action, index, className = "", onHover, children, headingId, fold }: RoyalCardProps) {
  const mark = emblem ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={emblem} alt="" className="royal-card-emblem" width={64} height={52} />
  ) : icon ? (
    <span className="royal-card-icon" aria-hidden="true">
      {icon}
    </span>
  ) : null;
  const cardId = `${headingId}-card`;
  const tileId = `${headingId}-tile`;

  return (
    <>
      {fold && (
        <button
          type="button"
          id={tileId}
          className="royal-tile darbar-rise"
          style={{ ["--i" as string]: index }}
          aria-expanded={fold.open}
          aria-controls={cardId}
          onClick={fold.onToggle}
        >
          {mark}
          <span className="royal-tile-label">{fold.label}</span>
          {fold.badge && <span className="royal-tile-badge">{fold.badge}</span>}
        </button>
      )}

      {/* Kept while closed, so nothing chosen inside is lost */}
      <section
        id={cardId}
        className={`royal-card darbar-rise ${fold ? "royal-card--opened" : ""} ${className}`}
        style={{ ["--i" as string]: fold ? 0 : index }}
        aria-labelledby={headingId}
        onPointerEnter={onHover}
        hidden={fold && !fold.open}
      >
        <CardCrest className="royal-card-crest" />
        <CornerFlourish className="royal-card-corner royal-card-corner--tl" />
        <CornerFlourish className="royal-card-corner royal-card-corner--tr" />
        <CornerFlourish className="royal-card-corner royal-card-corner--bl" />
        <CornerFlourish className="royal-card-corner royal-card-corner--br" />
        <span className="royal-card-sheen" aria-hidden="true" />

        <header className="royal-card-head">
          {!fold && mark}
          <div className="royal-card-titles">
            <h2 id={headingId} className="royal-card-title">
              {title}
            </h2>
            {subtitle && <p className="royal-card-subtitle">{subtitle}</p>}
          </div>
          {action}
          {fold && (
            <button
              type="button"
              className="royal-card-close"
              aria-label={`Close ${title}`}
              onClick={() => {
                fold.onToggle();
                document.getElementById(tileId)?.focus();
              }}
            >
              <X aria-hidden="true" />
            </button>
          )}
        </header>

        <div className="royal-card-body">{children}</div>
      </section>
    </>
  );
}
