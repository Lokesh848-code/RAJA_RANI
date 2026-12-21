import { Check, X } from "lucide-react";
import {
  ALL_ROLES,
  roleName,
  rolePoints,
  rolesForCount,
  type CodexBlock,
  type CodexChapter,
  type CodexItem,
} from "@/data/royalCodex";
import type { GameRole } from "@raja-rani/shared";
import { Flourish } from "./ornaments";
import { CODEX_ICONS, pad2 } from "./codexIcons";

const fmt = (n: number) => n.toLocaleString("en-IN");

function DraftTag() {
  return (
    <span className="codex-draft" title="This rule is not defined by the game yet. Edit it in src/data/royalCodex.ts.">
      Editable placeholder
    </span>
  );
}

function ItemText({ item }: { item: CodexItem }) {
  if (typeof item === "string") return <>{item}</>;
  return (
    <>
      {item.text} {item.draft && <DraftTag />}
    </>
  );
}

function shortName(role: (typeof ALL_ROLES)[number]) {
  return roleName(role).split(" (")[0];
}

function seatsFor(role: (typeof ALL_ROLES)[number]) {
  if (rolesForCount(5).includes(role)) return "All courts";
  if (rolesForCount(6).includes(role)) return "6 & 7 players";
  return "7 players";
}

function Block({ block }: { block: CodexBlock }) {
  const heading = block.heading && <h3 className="codex-h3">{block.heading}</h3>;

  switch (block.type) {
    case "paragraph":
      return (
        <section className="codex-section">
          {heading}
          <p className="codex-p">
            {block.text} {block.draft && <DraftTag />}
          </p>
        </section>
      );

    case "steps":
      return (
        <section className="codex-section">
          {heading}
          <ol className="codex-steps">
            {block.items.map((item, i) => (
              <li key={i}>
                <span className="codex-step-num" aria-hidden="true">
                  {i + 1}
                </span>
                <span>
                  <ItemText item={item} />
                </span>
              </li>
            ))}
          </ol>
        </section>
      );

    case "list":
      return (
        <section className="codex-section">
          {heading}
          <ul className={`codex-list ${block.tone ? `codex-list--${block.tone}` : ""}`}>
            {block.items.map((item, i) => (
              <li key={i}>
                <span className="codex-bullet" aria-hidden="true">
                  {block.tone === "allowed" ? (
                    <Check className="w-3 h-3" strokeWidth={3} />
                  ) : block.tone === "forbidden" ? (
                    <X className="w-3 h-3" strokeWidth={3} />
                  ) : null}
                </span>
                <span>
                  <ItemText item={item} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      );

    case "roles":
      return (
        <section className="codex-section">
          {heading}
          <table className="codex-table">
            <thead>
              <tr>
                <th>Title</th>
                <th className="text-right">Points</th>
                <th className="text-right">Seated in</th>
              </tr>
            </thead>
            <tbody>
              {ALL_ROLES.map((role) => (
                <tr key={role}>
                  <td>
                    <span className="codex-role">{shortName(role)}</span>{" "}
                    <span className="codex-role-sub">{roleName(role).match(/\((.*)\)/)?.[1]}</span>
                  </td>
                  <td className="text-right codex-num">{fmt(rolePoints(role))}</td>
                  <td className="text-right codex-muted">{seatsFor(role)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      );

    case "characters":
      return (
        <section className="codex-section">
          {heading}
          <ul className="codex-cast">
            {block.cast.map(({ role, text }) => (
              <li key={role}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/images/codex/characters/${role.toLowerCase()}.webp`}
                  alt={`${roleName(role)}, ${fmt(rolePoints(role))} points`}
                  draggable={false}
                />
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>
      );

    case "chain": {
      const deck = rolesForCount(block.playerCount);
      const steps = [
        { role: "RAJA" as GameRole, action: "reveals himself" },
        ...deck.slice(0, -1).map((role, i) => ({ role, action: `finds the ${shortName(deck[i + 1])}` })),
      ];
      return (
        <section className="codex-section">
          {heading}
          <ol className="codex-chain">
            {steps.map((step, i) => (
              <li key={i}>
                <span className="codex-chain-num">{i + 1}</span>
                <span>
                  <strong>{shortName(step.role)}</strong> {step.action}
                </span>
              </li>
            ))}
          </ol>
          {block.note && <p className="codex-note">{block.note}</p>}
        </section>
      );
    }

    case "scoring": {
      return (
        <section className="codex-section">
          {heading}
          <table className="codex-table">
            <thead>
              <tr>
                <th>Title</th>
                <th className="text-right">Earns</th>
              </tr>
            </thead>
            <tbody>
              {ALL_ROLES.filter((r) => r !== "MANTRI" && r !== "CHOR").map((role) => (
                <tr key={role}>
                  <td>{shortName(role)}</td>
                  <td className="text-right codex-num">+{fmt(rolePoints(role))}</td>
                </tr>
              ))}
              <tr>
                <td>Mantri / Chor, Chor named</td>
                <td className="text-right codex-num">
                  +{fmt(rolePoints("MANTRI"))} / {fmt(rolePoints("CHOR"))}
                </td>
              </tr>
              <tr>
                <td>Mantri / Chor, wrong guess</td>
                <td className="text-right codex-num">
                  {fmt(rolePoints("CHOR"))} / +{fmt(rolePoints("MANTRI"))}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      );
    }
  }
}

/** Chapter heading, drop-cap intro and the left-page blocks. */
export function ChapterOpening({ chapter }: { chapter: CodexChapter }) {
  const Icon = CODEX_ICONS[chapter.icon];
  const first = chapter.intro.charAt(0);
  const rest = chapter.intro.slice(1);
  return (
    <div className="codex-chapter-left">
      <header className="codex-chapter-head">
        <div className="codex-chapter-icon">
          <Icon className="w-5 h-5" />
        </div>
        <p className="codex-chapter-label">
          Chapter {pad2(chapter.number)}
          {chapter.category === "conduct" && <span className="codex-chapter-tag">Multiplayer conduct</span>}
        </p>
        <h2 className="codex-h2">{chapter.title}</h2>
        <Flourish className="codex-flourish" />
      </header>
      <p className="codex-p codex-intro">
        <span className="codex-dropcap" aria-hidden="true">
          {first}
        </span>
        <span className="sr-only">{first}</span>
        {rest}
      </p>
      {chapter.left.map((b, i) => (
        <Block key={i} block={b} />
      ))}
    </div>
  );
}

/** Right-page blocks of a chapter. */
export function ChapterRules({ chapter }: { chapter: CodexChapter }) {
  return (
    <div className="codex-chapter-right">
      {chapter.right.map((b, i) => (
        <Block key={i} block={b} />
      ))}
    </div>
  );
}
