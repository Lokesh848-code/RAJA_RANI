"use client";

import { useState } from "react";
import { ArrowRight, Feather } from "lucide-react";
import { CODEX_OATH } from "@/data/royalCodex";
import { Flourish } from "./ornaments";

/** Left page of the final leaf: the oath itself. */
export function OathText() {
  return (
    <div className="codex-chapter-left">
      <header className="codex-chapter-head">
        <div className="codex-chapter-icon">
          <Feather className="w-5 h-5" />
        </div>
        <p className="codex-chapter-label">The Final Page</p>
        <h2 className="codex-h2">{CODEX_OATH.title}</h2>
        <Flourish className="codex-flourish" />
      </header>
      <p className="codex-p codex-intro">
        <span className="codex-dropcap" aria-hidden="true">
          {CODEX_OATH.message.charAt(0)}
        </span>
        <span className="sr-only">{CODEX_OATH.message.charAt(0)}</span>
        {CODEX_OATH.message.slice(1)}
      </p>
      <ul className="codex-pledges">
        {CODEX_OATH.pledges.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}

/** Right page of the final leaf: checkbox and the button that enters the court. */
export function PlayerAcknowledgement({
  swornAt,
  onEnter,
}: {
  swornAt: string | null;
  onEnter: () => void;
}) {
  const [agreed, setAgreed] = useState(false);

  return (
    <div className="codex-oath">
      <div className="codex-seal" aria-hidden="true">
        <span>RR</span>
      </div>

      <label className={`codex-check ${agreed ? "is-checked" : ""}`}>
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="codex-check-input"
        />
        <span className="codex-check-box" aria-hidden="true" />
        <span>{CODEX_OATH.checkboxLabel}</span>
      </label>

      <button type="button" disabled={!agreed} onClick={onEnter} className="codex-oath-btn">
        {CODEX_OATH.buttonLabel}
        <ArrowRight className="w-4 h-4 shrink-0" />
      </button>

      {!agreed && <p className="codex-note text-center">Tick the oath above to enter the court.</p>}
      {swornAt && (
        <p className="codex-note text-center">
          You last took this oath on {new Date(swornAt).toLocaleDateString(undefined, { dateStyle: "long" })}.
        </p>
      )}
    </div>
  );
}
