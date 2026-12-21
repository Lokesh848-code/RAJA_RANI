import { PlayerAvatar } from "@/components/avatar/PlayerAvatar";
import {
  BOT_ARCHETYPES,
  BOT_DIFFICULTY_MARK,
  BOT_EMOTIONS,
  type BotDifficulty,
  type PublicPlayerInfo,
} from "@raja-rani/shared";

const DIFFICULTY_LABEL: Record<BotDifficulty, string> = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" };
const DOT_COLOR: Record<BotDifficulty, string> = {
  EASY: "bg-emerald-400",
  MEDIUM: "bg-amber-300",
  HARD: "bg-rose-400",
};

/** Embossed brass "BOT" crest with a difficulty mark (I / II / III). */
export function BotCrest({ difficulty, standIn = false }: { difficulty?: BotDifficulty; standIn?: boolean }) {
  const d = difficulty ?? "MEDIUM";
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold tracking-[0.14em] text-[#3a1a05] shadow-[inset_0_1px_0_rgba(255,240,190,0.8),inset_0_-1px_0_rgba(90,50,10,0.6),0_1px_2px_rgba(0,0,0,0.5)] ring-1 ring-[#7d5315]"
      style={{ background: "linear-gradient(180deg,#fff0b3 0%,#e0b552 45%,#a8741c 100%)" }}
      title={`${standIn ? "Stand-in bot" : "AI bot"} · ${DIFFICULTY_LABEL[d]}`}
    >
      {standIn ? "STAND-IN" : "BOT"}
      <span className="inline-flex items-center gap-0.5 rounded bg-[#3a1a05]/85 px-1 text-[9px] tracking-normal text-amber-100">
        <span className={`h-1.5 w-1.5 rounded-full ${DOT_COLOR[d]}`} aria-hidden="true" />
        {BOT_DIFFICULTY_MARK[d]}
      </span>
      <span className="sr-only">{DIFFICULTY_LABEL[d]} difficulty</span>
    </span>
  );
}

/** A bot's portrait with its current public mood pinned to the rim. */
export function BotFace({ player, className }: { player: PublicPlayerInfo; className?: string }) {
  const arch = BOT_ARCHETYPES[player.botArchetype ?? "SAGE"];
  const mood = BOT_EMOTIONS[player.botEmotion ?? "CALM"];
  return (
    <span className="bot-face relative inline-flex shrink-0">
      <PlayerAvatar avatar={player.avatar} username={player.username} className={className} />
      <span
        className="absolute -bottom-1 -right-1 rounded-full bg-[#1f1008] p-0.5 text-[10px] leading-none ring-1 ring-amber-500/60"
        title={mood.label}
        aria-label={`${arch.label}, ${mood.label.toLowerCase()}`}
      >
        {mood.icon}
      </span>
    </span>
  );
}
