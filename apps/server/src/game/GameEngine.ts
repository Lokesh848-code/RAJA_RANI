import {
  GameRole,
  DEFAULT_ROLE_CONFIGS,
  ROLES_BY_PLAYER_COUNT,
  nextRoleInChain,
  GameState,
  RoomStateView,
  PublicPlayerInfo,
  PrivateChitData,
  BotDifficulty,
  BotArchetype,
  BotEmotion,
  BotPace,
} from "@raja-rani/shared";

/** Public table talk a player showed during one round (chat only; never a chit). */
export interface RoundTells {
  spoke: boolean;
  denied: boolean;
}

/**
 * One finished hunt as everyone saw it: which rank was hunted, who turned out to
 * hold it, who was still hidden, and what each of them said while it lasted.
 * The hunted chit never moves during its hunt (a swap only ever moves the
 * seeker's chit and a non-target chit), so its holder is known for the whole hunt.
 */
export interface PublicHuntRecord {
  round: number;
  targetRole: GameRole;
  holderId: string;
  candidates: string[];
  tells: Record<string, RoundTells>;
}
/** @deprecated Older name of PublicHuntRecord. */
export type PublicRoundRecord = PublicHuntRecord;

export interface ActivePlayerState {
  userId: string;
  playerCode: string;
  username: string;
  avatar: string;
  /** Place round the table, counted clockwise from 0. */
  seat: number;
  socketId?: string;
  isHost: boolean;
  isReady: boolean;
  score: number;
  assignedRole?: GameRole;
  revealedRole?: GameRole;
  isConnected: boolean;
  /** AI seat. Bots have no account; stand-ins keep the human's account id. */
  isBot?: boolean;
  isStandIn?: boolean;
  botDifficulty?: BotDifficulty;
  botArchetype?: BotArchetype;
  botEmotion?: BotEmotion;
}

export interface ActiveRoomState {
  roomCode: string;
  isPrivate: boolean;
  maxPlayers: number;
  hostId: string;
  state: GameState;
  currentRound: number;
  totalRounds: number;
  targetScore: number;
  timeRemaining?: number;
  players: Map<string, ActivePlayerState>; // userId -> ActivePlayerState
  kingPlayerId?: string;
  mantriPlayerId?: string;
  chorPlayerId?: string;
  suspectPlayerId?: string;
  lastGuessCorrect?: boolean;
  roundScores?: Record<string, { role: GameRole; roundPoints: number; totalScore: number }>;
  winnerPlayerId?: string;

  // Turn flow: the Raja who must reveal (CHIT_PICKING) or the seeker (GUESSING_PHASE)
  currentGuesserId?: string;
  currentGuesserRole?: GameRole;
  currentTargetRole?: GameRole;
  /** Public identities: locked-in finders, plus the current seeker. */
  confirmedRoleUsers?: Set<string>;
  /** Hidden players known not to hold the hunted chit (they took a swapped, non-target chit). */
  clearedUserIds?: Set<string>;
  /** Guesses made this round; also numbers each bot decision so stale timers never act. */
  guessCount?: number;
  /** Hunts finished this round (a new hunt starts each time a rank is found). */
  huntIndex?: number;
  /** Who was still hidden when the current hunt began. */
  huntCandidates?: string[];
  lastGuess?: { guesserId: string; suspectId: string; correct: boolean; targetRole: GameRole };
  lastAnnouncement?: string;

  // Kulukkal (shuffle) phase bookkeeping
  kulukkal?: { round: number; seed: number; durationMs: number; endsAt: number };
  // Turn timer bookkeeping
  turnEndsAt?: number;
  turnDurationMs?: number;

  // AI bots
  botPace?: BotPace;
  /** A fixed time (ms) for every bot turn, instead of the pace. */
  botTurnMs?: number;
  /** Shorter kulukkal for brisk bot matches (ms). */
  kulukkalMs?: number;
  /** Begins by itself: a solo bot match once its host sits down, a matchmade one once everybody has. */
  autoStart?: boolean;
  /** Made by matchmaking, with players still on their way to their seats. */
  gathering?: boolean;
  autoStandIn?: boolean;
  /** Fixed when the match starts: any bot seat makes it a practice match. */
  isPractice?: boolean;
  /** Public table talk during the current hunt, and every finished hunt (what bots may learn from). */
  roundTells?: Record<string, RoundTells>;
  publicHistory?: PublicHuntRecord[];
}

/** True for a bot seat that has no human account behind it. */
export const isPureBot = (p: ActivePlayerState) => !!p.isBot && !p.isStandIn;

export type GuessOutcome = "FOUND" | "SWAPPED" | "ROUND_OVER";

export interface GuessResult {
  outcome: GuessOutcome;
  isCorrect: boolean;
  announcement: string;
  isMatchFinished: boolean;
  /** Present when the round is over. */
  roundResult?: RoundResult;
}

export interface RoundResult {
  round: number;
  mantriId: string;
  chorId: string;
  suspectId: string;
  isCorrect: boolean;
  scores: Record<string, number>;
  roles: Record<string, GameRole>;
}

export class GameEngine {
  // Generates randomized chit roles for the given number of players
  public static distributeChits(playerCount: number): GameRole[] {
    const roles = ROLES_BY_PLAYER_COUNT[playerCount] || ROLES_BY_PLAYER_COUNT[5];
    const shuffled = [...roles];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  // Returns masked public state safe to broadcast to any player in the room
  public static getPublicRoomView(room: ActiveRoomState): RoomStateView {
    const showAllRoles = room.state === "ROUND_RESULTS" || room.state === "MATCH_FINISHED";
    const inSeatOrder = Array.from(room.players.values()).sort((a, b) => a.seat - b.seat);
    const publicPlayers: PublicPlayerInfo[] = inSeatOrder.map((p) => ({
      userId: p.userId,
      playerCode: p.playerCode,
      username: p.username,
      avatar: p.avatar,
      seat: p.seat,
      isHost: p.isHost,
      isReady: p.isReady,
      score: p.score,
      // In ROUND_RESULTS or MATCH_FINISHED, everyone's role can be shown
      revealedRole: showAllRoles ? p.assignedRole : p.revealedRole,
      isConnected: p.isConnected,
      isBot: p.isBot || undefined,
      isStandIn: p.isStandIn || undefined,
      botDifficulty: p.isBot ? p.botDifficulty : undefined,
      botArchetype: p.isBot ? p.botArchetype : undefined,
      botEmotion: p.isBot ? p.botEmotion : undefined,
    }));

    return {
      roomCode: room.roomCode,
      isPrivate: room.isPrivate,
      maxPlayers: room.maxPlayers,
      hostId: room.hostId,
      state: room.state,
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      targetScore: room.targetScore,
      timeRemaining: room.timeRemaining,
      players: publicPlayers,
      // The Raja is public once revealed; the rest only when the round is over
      kingPlayerId: room.state === "CHIT_PICKING" ? undefined : room.kingPlayerId,
      mantriPlayerId: showAllRoles ? room.mantriPlayerId : undefined,
      chorPlayerId: showAllRoles ? room.chorPlayerId : undefined,
      suspectPlayerId: room.suspectPlayerId,
      lastGuessCorrect: room.lastGuessCorrect,
      roundScores: room.roundScores,
      winnerPlayerId: room.winnerPlayerId,
      currentGuesserId: room.currentGuesserId,
      currentGuesserRole: room.currentGuesserRole,
      currentTargetRole: room.currentTargetRole,
      confirmedRoleUsers: room.confirmedRoleUsers ? Array.from(room.confirmedRoleUsers) : [],
      clearedUserIds: room.clearedUserIds ? Array.from(room.clearedUserIds) : [],
      guessCount: room.guessCount ?? 0,
      lastGuess: room.lastGuess,
      lastAnnouncement: room.lastAnnouncement,
      kulukkal:
        room.state === "SHUFFLING" && room.kulukkal
          ? {
              round: room.kulukkal.round,
              seed: room.kulukkal.seed,
              durationMs: room.kulukkal.durationMs,
              remainingMs: Math.max(0, room.kulukkal.endsAt - Date.now()),
            }
          : undefined,
      turnEndsInMs: room.turnEndsAt ? Math.max(0, room.turnEndsAt - Date.now()) : undefined,
      turnDurationMs: room.turnEndsAt ? room.turnDurationMs : undefined,
      isPractice:
        room.state === "LOBBY" ? Array.from(room.players.values()).some((p) => p.isBot) : !!room.isPractice,
      botPace: room.botPace,
      gathering: room.gathering || undefined,
      autoStandIn: room.autoStandIn,
    };
  }

  private static clearRoundState(room: ActiveRoomState): void {
    room.turnEndsAt = undefined;
    room.kingPlayerId = undefined;
    room.mantriPlayerId = undefined;
    room.chorPlayerId = undefined;
    room.suspectPlayerId = undefined;
    room.lastGuessCorrect = undefined;
    room.roundScores = undefined;
    room.currentGuesserId = undefined;
    room.currentGuesserRole = undefined;
    room.currentTargetRole = undefined;
    room.confirmedRoleUsers = new Set<string>();
    room.clearedUserIds = new Set<string>();
    room.guessCount = 0;
    room.huntIndex = 0;
    room.huntCandidates = [];
    room.lastGuess = undefined;
  }

  // Enters the Kulukkal (shuffle) phase: previous chits are collected back into the bowl.
  // Roles are cleared so no stale chit can leak while the bowl is being shaken.
  public static beginKulukkal(room: ActiveRoomState, durationMs: number): void {
    room.state = "SHUFFLING";
    room.kulukkal = {
      round: room.currentRound,
      seed: Math.floor(Math.random() * 0x7fffffff),
      durationMs,
      endsAt: Date.now() + durationMs,
    };
    this.clearRoundState(room);
    room.roundTells = {};
    for (const p of room.players.values()) {
      p.assignedRole = undefined;
      p.revealedRole = undefined;
      if (p.isBot) p.botEmotion = "CALM";
    }
    room.lastAnnouncement = `🥣 Kulukkal! The chits are being shaken in the brass bowl for Round ${room.currentRound}...`;
  }

  public static findByRole(room: ActiveRoomState, role: GameRole): ActivePlayerState | undefined {
    for (const p of room.players.values()) if (p.assignedRole === role) return p;
    return undefined;
  }

  // Players the seeker may legally name: anyone whose identity is still hidden
  public static getEligibleSuspects(room: ActiveRoomState, guesserUserId: string): ActivePlayerState[] {
    return Array.from(room.players.values()).filter(
      (p) => p.userId !== guesserUserId && !room.confirmedRoleUsers?.has(p.userId)
    );
  }

  // Picks the leader (first player with the highest score)
  public static pickWinner(room: ActiveRoomState): string {
    let maxScore = -Infinity;
    let winnerId = "";
    for (const p of room.players.values()) {
      if (p.score > maxScore) {
        maxScore = p.score;
        winnerId = p.userId;
      }
    }
    return winnerId;
  }

  // Gets private chit for specific player (Strictly secret)
  public static getPrivateChit(player: ActivePlayerState): PrivateChitData | null {
    if (!player.assignedRole) return null;
    return {
      role: player.assignedRole,
      roleConfig: DEFAULT_ROLE_CONFIGS[player.assignedRole],
    };
  }

  // Starts a round: deals chits and hands the first move to the Raja, who must reveal
  public static startRound(room: ActiveRoomState): void {
    const playerArray = Array.from(room.players.values());
    const shuffledRoles = this.distributeChits(playerArray.length);

    room.state = "CHIT_PICKING";
    room.kulukkal = undefined;
    this.clearRoundState(room);

    playerArray.forEach((player, idx) => {
      player.assignedRole = shuffledRoles[idx];
      player.revealedRole = undefined;
    });

    const raja = this.findByRole(room, "RAJA")!;
    room.kingPlayerId = raja.userId;
    room.currentGuesserId = raja.userId;
    room.currentGuesserRole = "RAJA";
    room.currentTargetRole = nextRoleInChain("RAJA", room.players.size);
    room.lastAnnouncement = "Chits distributed! The Raja must reveal himself.";
  }

  private static roleName(role?: GameRole): string {
    return role ? DEFAULT_ROLE_CONFIGS[role].name : "";
  }

  /** Begins the hunt for the seeker's next rank. */
  private static beginHunt(room: ActiveRoomState, seekerId: string): void {
    const seeker = room.players.get(seekerId)!;
    room.state = "GUESSING_PHASE";
    room.currentGuesserId = seekerId;
    room.currentGuesserRole = seeker.assignedRole;
    room.currentTargetRole = nextRoleInChain(seeker.assignedRole!, room.players.size);
    room.clearedUserIds = new Set();
    room.roundTells = {};
    room.huntCandidates = this.getEligibleSuspects(room, seekerId).map((p) => p.userId);
  }

  /** The Raja reveals his chit and starts the hunt for the Rani. */
  public static revealRoyal(
    room: ActiveRoomState,
    userId: string,
    auto = false
  ): { revealedRole: GameRole; guessingStarted: boolean } {
    if (room.state !== "CHIT_PICKING") throw new Error("This is not the time for the royal reveal");
    if (room.currentGuesserId !== userId) throw new Error("It is not your turn to reveal!");
    const player = room.players.get(userId);
    if (!player || player.assignedRole !== "RAJA") throw new Error("Only the Raja reveals himself!");

    player.revealedRole = "RAJA";
    room.confirmedRoleUsers ??= new Set();
    room.confirmedRoleUsers.add(userId);
    this.beginHunt(room, userId);
    const prefix = auto ? "⏳ Time's up! " : "";
    room.lastAnnouncement = `${prefix}👑 ${player.username} is the Raja! Now the Raja must find the ${this.roleName(room.currentTargetRole)}.`;
    return { revealedRole: "RAJA", guessingStarted: true };
  }

  /**
   * The seeker names who they think holds the next rank.
   *  - Right: the seeker's chit is locked in (they keep its points this round), the
   *    found player is revealed and becomes the seeker for the rank below.
   *  - Wrong: the two chits are swapped. The named player now holds the seeker's chit,
   *    is revealed as that rank and hunts the same target; the old seeker takes the
   *    named player's chit and goes back into hiding.
   *  - When the Chor is found the round ends: everyone scores the chit they hold.
   */
  public static makeGuess(
    room: ActiveRoomState,
    guesserUserId: string,
    suspectUserId: string,
    auto = false
  ): GuessResult {
    if (room.state !== "GUESSING_PHASE") throw new Error("This is not the time to guess");
    if (room.currentGuesserId !== guesserUserId) throw new Error("It is not your turn to guess!");
    if (guesserUserId === suspectUserId) throw new Error("You cannot select yourself!");
    if (room.confirmedRoleUsers?.has(suspectUserId)) throw new Error("That player's identity is already confirmed!");

    const seeker = room.players.get(guesserUserId);
    const suspect = room.players.get(suspectUserId);
    if (!seeker || !suspect) throw new Error("Player not found in room");
    const seekerRole = seeker.assignedRole!;
    const target = room.currentTargetRole!;
    const prefix = auto ? "⏳ Time's up! " : "";

    room.guessCount = (room.guessCount ?? 0) + 1;
    const correct = suspect.assignedRole === target;
    room.lastGuess = { guesserId: seeker.userId, suspectId: suspect.userId, correct, targetRole: target };
    room.suspectPlayerId = suspect.userId;
    room.lastGuessCorrect = correct;

    if (!correct) {
      const wasRole = suspect.assignedRole!;
      seeker.assignedRole = wasRole;
      seeker.revealedRole = undefined;
      suspect.assignedRole = seekerRole;
      suspect.revealedRole = seekerRole;
      room.confirmedRoleUsers!.delete(seeker.userId);
      room.confirmedRoleUsers!.add(suspect.userId);
      // The old seeker now holds a chit that is known not to be the target
      room.clearedUserIds ??= new Set();
      room.clearedUserIds.delete(suspect.userId);
      room.clearedUserIds.add(seeker.userId);
      room.currentGuesserId = suspect.userId;
      if (seekerRole === "RAJA") room.kingPlayerId = suspect.userId;
      room.lastAnnouncement = `${prefix}🔄 Wrong! ${suspect.username} is not the ${this.roleName(target)}. The chits are swapped: ${suspect.username} is now the ${this.roleName(seekerRole)} and must find the ${this.roleName(target)}.`;
      return { outcome: "SWAPPED", isCorrect: false, announcement: room.lastAnnouncement, isMatchFinished: false };
    }

    // Found: close this hunt in the public record, lock the seeker in, reveal the found player
    room.publicHistory ??= [];
    room.publicHistory.push({
      round: room.currentRound,
      targetRole: target,
      holderId: suspect.userId,
      candidates: [...(room.huntCandidates ?? [])],
      tells: { ...(room.roundTells ?? {}) },
    });
    if (room.publicHistory.length > 120) room.publicHistory.shift();
    room.huntIndex = (room.huntIndex ?? 0) + 1;

    suspect.revealedRole = target;
    room.confirmedRoleUsers!.add(suspect.userId);
    const found = `${prefix}🎯 ${seeker.username} the ${this.roleName(seekerRole)} found the ${this.roleName(target)}: ${suspect.username}! +${DEFAULT_ROLE_CONFIGS[seekerRole].points} locked in.`;

    if (target === "CHOR") return this.finishRound(room, seeker, suspect, found);

    this.beginHunt(room, suspect.userId);
    // Only one hidden chit left: it must be the next rank, so it is found at once
    const left = this.getEligibleSuspects(room, suspect.userId);
    if (left.length === 1) {
      const next = this.makeGuess(room, suspect.userId, left[0].userId);
      next.announcement = `${found} ${next.announcement}`;
      room.lastAnnouncement = next.announcement;
      return next;
    }
    room.lastAnnouncement = `${found} Now ${suspect.username} the ${this.roleName(target)} must find the ${this.roleName(room.currentTargetRole)}.`;
    return { outcome: "FOUND", isCorrect: true, announcement: room.lastAnnouncement, isMatchFinished: false };
  }

  /** @deprecated Use makeGuess. */
  public static makeMantriGuess(room: ActiveRoomState, guesserUserId: string, suspectUserId: string): GuessResult {
    return this.makeGuess(room, guesserUserId, suspectUserId);
  }

  /** The Chor is caught: every player scores the chit they hold now (the Chor scores 0). */
  private static finishRound(
    room: ActiveRoomState,
    catcher: ActivePlayerState,
    chor: ActivePlayerState,
    found: string
  ): GuessResult {
    const roundScores: Record<string, { role: GameRole; roundPoints: number; totalScore: number }> = {};
    const roles: Record<string, GameRole> = {};
    const scores: Record<string, number> = {};
    for (const p of room.players.values()) {
      const role = p.assignedRole!;
      const roundPoints = DEFAULT_ROLE_CONFIGS[role].points;
      p.score += roundPoints;
      p.revealedRole = role;
      roles[p.userId] = role;
      scores[p.userId] = p.score;
      roundScores[p.userId] = { role, roundPoints, totalScore: p.score };
    }

    const announcement = `${found} ⛓️ The Chor is caught and the round is over!`;
    room.roundScores = roundScores;
    room.state = "ROUND_RESULTS";
    room.kingPlayerId = this.findByRole(room, "RAJA")?.userId;
    room.mantriPlayerId = catcher.userId; // the one who caught the Chor
    room.chorPlayerId = chor.userId;
    room.currentGuesserId = undefined;
    room.currentTargetRole = undefined;
    room.clearedUserIds = new Set();
    room.lastAnnouncement = announcement;

    const hasReachedTargetScore = Array.from(room.players.values()).some((p) => p.score >= room.targetScore);
    const isMatchFinished = hasReachedTargetScore || room.currentRound >= room.totalRounds;
    if (isMatchFinished) {
      room.winnerPlayerId = this.pickWinner(room);
      room.state = "MATCH_FINISHED";
    }

    return {
      outcome: "ROUND_OVER",
      isCorrect: true,
      announcement,
      isMatchFinished,
      roundResult: {
        round: room.currentRound,
        mantriId: catcher.userId,
        chorId: chor.userId,
        suspectId: chor.userId,
        isCorrect: true,
        scores,
        roles,
      },
    };
  }
}
