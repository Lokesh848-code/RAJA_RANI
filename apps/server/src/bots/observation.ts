import type { BotDifficulty, GameRole, RoomStateView } from "@raja-rani/shared";
import { GameEngine, type ActiveRoomState, type PublicHuntRecord, type RoundTells } from "../game/GameEngine";

/**
 * Everything a bot may know when it decides. It is built only from:
 *  - the public room view (the same masked state every client receives),
 *  - the bot's own private chit,
 *  - public table talk, and who held each rank in past hunts once it was found.
 * A bot never sees another player's hidden chit, exactly like a human player.
 */
export interface BotObservation {
  selfId: string;
  difficulty: BotDifficulty;
  myRole?: GameRole;
  view: RoomStateView;
  /** Chat signals seen during the current hunt, keyed by player. */
  tells: Record<string, RoundTells>;
  /** Finished hunts: who turned out to hold each hunted rank, and what was said. */
  history: PublicHuntRecord[];
}

export function buildObservation(room: ActiveRoomState, botId: string): BotObservation {
  const self = room.players.get(botId);
  if (!self) throw new Error("Bot is not seated in this room");
  return {
    selfId: botId,
    difficulty: self.botDifficulty ?? "MEDIUM",
    myRole: self.assignedRole,
    view: GameEngine.getPublicRoomView(room),
    tells: structuredClone(room.roundTells ?? {}),
    history: structuredClone(room.publicHistory ?? []),
  };
}

/** Players the observer may legally accuse: hidden identities other than their own. */
export function hiddenSuspects(obs: BotObservation): string[] {
  const confirmed = new Set(obs.view.confirmedRoleUsers ?? []);
  return obs.view.players.map((p) => p.userId).filter((id) => id !== obs.selfId && !confirmed.has(id));
}

/** Hidden players who, after a swap, publicly hold a chit that is not the hunted one. */
export function clearedSuspects(obs: BotObservation): Set<string> {
  return new Set(obs.view.clearedUserIds ?? []);
}
