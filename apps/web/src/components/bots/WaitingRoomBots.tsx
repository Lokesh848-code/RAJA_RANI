"use client";

import { useState } from "react";
import { Bot, Minus, Plus, Users } from "lucide-react";
import type { Socket } from "socket.io-client";
import type {
  BotDifficulty,
  ClientToServerEvents,
  RoomStateView,
  ServerToClientEvents,
} from "@raja-rani/shared";
import { BotCrest } from "./BotCrest";

const LEVELS: { id: BotDifficulty; label: string }[] = [
  { id: "EASY", label: "Easy" },
  { id: "MEDIUM", label: "Medium" },
  { id: "HARD", label: "Hard" },
];

/**
 * Host controls in the waiting chamber: seat, dismiss and tune AI bots,
 * fill the empty thrones, and allow stand-ins for players who drop mid-match.
 */
export function WaitingRoomBots({
  room,
  socket,
}: {
  room: RoomStateView;
  socket: Socket<ServerToClientEvents, ClientToServerEvents> | null;
}) {
  const [level, setLevel] = useState<BotDifficulty>("MEDIUM");
  const bots = room.players.filter((p) => p.isBot);
  const humans = room.players.length - bots.length;
  const empty = room.maxPlayers - room.players.length;

  return (
    <section
      aria-labelledby="bot-seats-heading"
      className="text-left"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id="bot-seats-heading" className="font-royal text-sm font-bold text-amber-300 flex items-center gap-2">
          <Bot className="w-4 h-4" aria-hidden="true" />
          AI Bot Seats
        </h3>
        <p className="text-[13px] text-[#dfc89e] flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" aria-hidden="true" />
          {humans} human{humans === 1 ? "" : "s"} · {bots.length} bot{bots.length === 1 ? "" : "s"} · {empty} empty
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Difficulty for new bots" className="flex rounded-xl border border-amber-500/30 overflow-hidden">
          {LEVELS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={level === l.id}
              onClick={() => setLevel(l.id)}
              className={`px-3 min-h-10 text-[13px] font-bold transition ${
                level === l.id ? "bg-amber-500/25 text-amber-200" : "text-[#dfc89e] hover:text-amber-200"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={empty === 0}
          onClick={() => socket?.emit("room:add-bot", { difficulty: level })}
          className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 min-h-10 text-[13px] font-bold text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add AI Bot
        </button>
        <button
          type="button"
          disabled={bots.length === 0}
          onClick={() => socket?.emit("room:remove-bot")}
          className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 min-h-10 text-[13px] font-bold text-amber-300 hover:bg-amber-500/20 disabled:opacity-40"
        >
          <Minus className="w-3.5 h-3.5" aria-hidden="true" /> Remove Bot
        </button>
        <button
          type="button"
          disabled={empty === 0}
          onClick={() => socket?.emit("room:fill-bots", level)}
          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#f6d77b] to-[#c98f2e] px-3 min-h-10 text-[13px] font-extrabold text-[#3a0a0e] disabled:opacity-40"
        >
          Fill Empty Seats with AI
        </button>
      </div>

      {bots.length > 0 && (
        <ul className="mt-3 space-y-1.5" aria-label="Bots in this court">
          {bots.map((b) => (
            <li key={b.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#1c0406]/60 px-3 min-h-10 text-xs">
              <span className="flex items-center gap-2 text-[#f7eedb]">
                <BotCrest difficulty={b.botDifficulty} />
                {b.username}
              </span>
              <span className="flex items-center gap-1.5">
                <label className="sr-only" htmlFor={`lvl-${b.userId}`}>
                  Difficulty for {b.username}
                </label>
                <select
                  id={`lvl-${b.userId}`}
                  value={b.botDifficulty ?? "MEDIUM"}
                  onChange={(e) => socket?.emit("room:set-bot-difficulty", b.userId, e.target.value as BotDifficulty)}
                  className="rounded-lg border border-[#b98632] bg-[#1c0406] px-2 py-1 text-[13px] text-amber-200"
                >
                  {LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => socket?.emit("room:remove-bot", b.userId)}
                  className="rounded-lg px-2 py-1 text-[13px] text-[#dfc89e] hover:bg-rose-500/15 hover:text-rose-300"
                  aria-label={`Dismiss ${b.username}`}
                >
                  Dismiss
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <label className="mt-3 flex items-center gap-2 text-[13px] text-[#f0dfb8]">
        <input
          type="checkbox"
          checked={!!room.autoStandIn}
          onChange={(e) => socket?.emit("room:set-auto-stand-in", e.target.checked)}
          className="accent-amber-500"
        />
        If a player drops for 30s mid-match, a stand-in bot plays their seat until they return
      </label>
      {bots.length > 0 && (
        <p className="mt-2 text-xs text-[#dfc89e]">
          Courts with bots are practice matches: results go to the practice board, never the ranked one.
        </p>
      )}
    </section>
  );
}
