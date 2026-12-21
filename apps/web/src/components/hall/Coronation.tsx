"use client";

import { useEffect } from "react";
import confetti from "canvas-confetti";
import { Crown, LogOut, Swords } from "lucide-react";
import { type PublicPlayerInfo } from "@raja-rani/shared";
import { PlayerAvatar, avatarOf, seatedAvatar } from "@/components/avatar/PlayerAvatar";
import { BotCrest } from "@/components/bots/BotCrest";
import { CornerFlourish } from "@/components/darbar/ornaments";
import { sounds } from "@/lib/soundEffects";

interface CoronationProps {
  players: PublicPlayerInfo[];
  winnerId?: string;
  myUserId?: string;
  isHost: boolean;
  isPractice?: boolean;
  onRematch: () => void;
  onLeave: () => void;
}

export interface RankedPlayer {
  player: PublicPlayerInfo;
  rank: number;
}

/** Highest score first, the declared winner leading any tie; equal scores share a rank. */
export function rankPlayers(players: PublicPlayerInfo[], winnerId?: string): RankedPlayer[] {
  const sorted = [...players].sort(
    (a, b) => b.score - a.score || Number(b.userId === winnerId) - Number(a.userId === winnerId)
  );
  return sorted.map((player) => ({ player, rank: 1 + sorted.filter((o) => o.score > player.score).length }));
}

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII"];

function Throne({ grand = false }: { grand?: boolean }) {
  return (
    <svg className="crown-throne" viewBox="0 0 200 260" aria-hidden="true">
      <defs>
        <linearGradient id="thr-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f9dc8c" />
          <stop offset=".45" stopColor="#c48a31" />
          <stop offset="1" stopColor="#6d4412" />
        </linearGradient>
        <radialGradient id="thr-velvet" cx=".5" cy=".3" r=".8">
          <stop offset="0" stopColor="#a3202c" />
          <stop offset="1" stopColor="#43090e" />
        </radialGradient>
        <pattern id="thr-tuft" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M0 0 11 11 22 0M0 22 11 11 22 22" fill="none" stroke="#3a070b" strokeOpacity=".55" />
          <circle cx="11" cy="11" r="1.7" fill="#d9a441" />
        </pattern>
      </defs>
      <path d="M22 200V78C22 30 62 22 100 6c38 16 78 24 78 72v122Z" fill="url(#thr-gold)" />
      <path d="M34 200V82c0-38 34-46 66-60 32 14 66 22 66 60v118Z" fill="url(#thr-velvet)" />
      <path d="M34 200V82c0-38 34-46 66-60 32 14 66 22 66 60v118Z" fill="url(#thr-tuft)" />
      {grand && <path d="M100 0l7 9 10-5-4 14H87L83 4l10 5Z" fill="#fbe39b" />}
      <circle cx="22" cy="74" r="7" fill="url(#thr-gold)" />
      <circle cx="178" cy="74" r="7" fill="url(#thr-gold)" />
      <rect x="14" y="176" width="172" height="26" rx="9" fill="#8a1824" />
      <rect x="10" y="198" width="180" height="16" rx="5" fill="url(#thr-gold)" />
      <path d="M16 214h20l-5 42H18ZM164 214h20l-2 42h-13Z" fill="url(#thr-gold)" />
      <path d="M8 146c0-10 26-10 26 2v52H16v-40c-6 0-8-6-8-14ZM192 146c0-10-26-10-26 2v52h18v-40c6 0 8-6 8-14Z" fill="url(#thr-gold)" />
    </svg>
  );
}

/** The end of the match: the champion enthroned, runners-up beside them, and the full roll of honour. */
export function Coronation({ players, winnerId, myUserId, isHost, isPractice, onRematch, onLeave }: CoronationProps) {
  const ranked = rankPlayers(players, winnerId);
  const podium = ranked.slice(0, 3);
  const top = ranked[0]?.player.score ?? 0;
  const champions = ranked.filter((r) => r.rank === 1);

  useEffect(() => {
    sounds.playRoyalFanfare();
    sounds.playCoinClink();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const end = Date.now() + 3200;
    let raf = 0;
    const frame = () => {
      const shared = { particleCount: 3, spread: 58, colors: ["#f6d77b", "#d4a13b", "#fff0b3", "#8f1d2c"], zIndex: 70 };
      confetti({ ...shared, angle: 60, origin: { x: 0, y: 0.7 } });
      confetti({ ...shared, angle: 120, origin: { x: 1, y: 0.7 } });
      if (Date.now() < end) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <section className="crown" role="dialog" aria-modal="true" aria-labelledby="crown-title">
      <div className="crown-rays" aria-hidden="true" />
      <div className="crown-inner">
        <header className="crown-head">
          <p>{champions.length > 1 ? "The throne is shared" : "The court has a new sovereign"}</p>
          <h2 id="crown-title">{champions.map((c) => c.player.username).join(" & ")}</h2>
        </header>

        <div className="crown-body">
          <ol className="crown-podium" aria-label="Podium">
            {podium.map(({ player, rank }, i) => (
              <li key={player.userId} className={`crown-place crown-place--${i + 1}`}>
                <div className="crown-figure">
                  <Throne grand={i === 0} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={seatedAvatar(avatarOf(player))}
                    alt=""
                    draggable={false}
                  />
                </div>
                <div className="crown-step">
                  <span className="crown-numeral" aria-label={`Rank ${rank}`}>
                    {ROMAN[rank]}
                  </span>
                  <strong title={player.username}>{player.username}</strong>
                  <span>{player.score.toLocaleString("en-IN")} pts</span>
                </div>
              </li>
            ))}
          </ol>

          <div className="crown-scroll">
            <CornerFlourish className="crown-corner crown-corner--l" aria-hidden="true" />
            <CornerFlourish className="crown-corner crown-corner--r" aria-hidden="true" />
            <h3>Roll of Honour</h3>
            <ol>
              {ranked.map(({ player, rank }) => (
                <li key={player.userId} className={`${rank === 1 ? "is-first" : ""} ${player.userId === myUserId ? "is-self" : ""}`}>
                  <span className="crown-rank">{rank === 1 ? <Crown aria-label="1" /> : rank}</span>
                  <PlayerAvatar avatar={player.avatar} username={player.username} className="hall-face" />
                  <span className="crown-name">
                    <b title={player.username}>{player.username}</b>
                    {player.userId === myUserId && <em>You</em>}
                    {player.isBot && <BotCrest difficulty={player.botDifficulty} standIn={player.isStandIn} />}
                    <i style={{ width: `${top > 0 ? Math.max(3, (player.score / top) * 100) : 3}%` }} aria-hidden="true" />
                  </span>
                  <span className="crown-score">{player.score.toLocaleString("en-IN")}</span>
                </li>
              ))}
            </ol>
            {isPractice && <p className="crown-note">Practice match: not counted on the ranked board.</p>}
            <div className="crown-actions">
              {isHost ? (
                <button type="button" className="hall-btn hall-btn--gold" onClick={onRematch}>
                  <Swords aria-hidden="true" /> Start next match
                </button>
              ) : (
                <p className="crown-note">Waiting for the host to begin the next match…</p>
              )}
              <button type="button" className="hall-btn" onClick={onLeave}>
                <LogOut aria-hidden="true" /> Return to lobby
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
