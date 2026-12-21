import type { ReactNode } from "react";

/**
 * One parchment page: aged paper, a gold ruled border, a scrollable text
 * area and a running footer. `side` shades the edge that meets the spine.
 */
export function BookPage({
  side,
  footer,
  children,
}: {
  side: "left" | "right" | "single";
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`codex-page codex-page--${side}`}>
      <div className="codex-page-frame" aria-hidden="true">
        <span className="codex-page-gem codex-page-gem--tl" />
        <span className="codex-page-gem codex-page-gem--tr" />
        <span className="codex-page-gem codex-page-gem--bl" />
        <span className="codex-page-gem codex-page-gem--br" />
      </div>
      <div className="codex-page-body">{children}</div>
      {footer && <div className="codex-page-footer">{footer}</div>}
    </div>
  );
}
