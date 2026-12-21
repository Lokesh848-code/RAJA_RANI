"use client";

import { DEFAULT_ROLE_CONFIGS, type GameRole, type RoomStateView } from "@raja-rani/shared";
import { ArrowLeftRight } from "lucide-react";
import { PlayerAvatar } from "@/components/avatar/PlayerAvatar";
import { shortRole } from "./seating";

/** A wrong guess: the seeker and the player they named have traded chits. */
export interface ChitSwap {
  key: string;
  guesserId: string;
  suspectId: string;
  targetRole: GameRole;
}

/** The wrong guess behind the current room state, if the last guess was one. */
export function swapOf(room: RoomStateView): ChitSwap | null {
  if (room.state !== "GUESSING_PHASE" || !room.lastGuess || room.lastGuess.correct) return null;
  const { guesserId, suspectId, targetRole } = room.lastGuess;
  return { key: `${room.currentRound}:${room.guessCount ?? 0}`, guesserId, suspectId, targetRole };
}

/** Tells the whole court which two players just swapped chits, and why. */
export function SwapNotice({
  swap,
  room,
  myUserId,
  myRole,
}: {
  swap: ChitSwap;
  room: RoomStateView;
  myUserId?: string;
  /** The chit the viewer holds now. */
  myRole?: GameRole;
}) {
  const player = (id: string) => room.players.find((p) => p.userId === id);
  const label = (id: string) => (id === myUserId ? "You" : player(id)?.username ?? "A guest");
  const face = (id: string) => (
    <PlayerAvatar avatar={player(id)?.avatar} username={player(id)?.username ?? "?"} className="hall-face hall-face--lg" />
  );
  const role = (r?: GameRole) => (r ? shortRole(DEFAULT_ROLE_CONFIGS[r].name) : "");
  const guesser = label(swap.guesserId);
  const suspect = label(swap.suspectId);
  const iGuessed = swap.guesserId === myUserId;
  const iWasNamed = swap.suspectId === myUserId;
  const target = role(swap.targetRole);

  return (
    <div className={`swap-notice ${iGuessed || iWasNamed ? "is-mine" : ""}`}>
      <h2>Chits swapped!</h2>
      <div className="swap-pair">
        <b title={guesser}>
          {face(swap.guesserId)}
          <span>{guesser}</span>
        </b>
        <ArrowLeftRight aria-label="swapped with" />
        <b title={suspect}>
          {face(swap.suspectId)}
          <span>{suspect}</span>
        </b>
      </div>
      <p>
        Wrong guess: {iWasNamed ? "you are" : `${suspect} is`} not the {target}.
      </p>
      {(iGuessed || iWasNamed) && myRole && (
        <p className="swap-mine">
          You now hold the {role(myRole)}.{iWasNamed && ` Find the ${target}!`}
        </p>
      )}
    </div>
  );
}
