"use client";

import { DEFAULT_ROLE_CONFIGS, type RoomStateView } from "@raja-rani/shared";
import { PlayerAvatar } from "@/components/avatar/PlayerAvatar";
import { shortRole } from "./seating";

/** Round results, unrolled over the table: who held which chit and what it earned them. */
export function RoundScroll({ room, myUserId }: { room: RoomStateView; myUserId?: string }) {
  const player = (id?: string) => room.players.find((p) => p.userId === id);
  const nameOf = (id?: string) => player(id)?.username;
  const rows = Object.entries(room.roundScores ?? {}).sort(([, a], [, b]) => b.roundPoints - a.roundPoints);
  const chor = nameOf(room.chorPlayerId);
  return (
    <section className="round-scroll" aria-labelledby="round-scroll-title">
      <h2 id="round-scroll-title">Round {room.currentRound} decree</h2>
      <p>
        {nameOf(room.mantriPlayerId) ?? "The court"} caught the Chor{chor ? `, ${chor}` : ""}. Everyone scores the chit they
        ended with.
      </p>
      <ul>
        {rows.map(([uid, s]) => (
          <li key={uid} className={uid === myUserId ? "is-self" : ""}>
            <PlayerAvatar avatar={player(uid)?.avatar} username={nameOf(uid) ?? "?"} className="hall-face" />
            <b title={nameOf(uid)}>{nameOf(uid) ?? "Departed guest"}</b>
            <span>{shortRole(DEFAULT_ROLE_CONFIGS[s.role].name)}</span>
            <strong>+{s.roundPoints}</strong>
          </li>
        ))}
      </ul>
      {room.currentRound < room.totalRounds && <small>The next kulukkal begins shortly…</small>}
    </section>
  );
}
