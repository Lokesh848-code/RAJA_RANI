import { BOT_PACE_MS, type BotPace, type GameRole } from "@raja-rani/shared";
import type { ActiveRoomState, ActivePlayerState } from "../game/GameEngine";
import { buildObservation } from "./observation";
import { chooseSuspect, decideTableTalk, type Rng } from "./strategies";
import { LINES, pick } from "./personas";
import { flavourLine } from "./taunts";

export interface BotHooks {
  /** The Raja (a bot) reveals himself. */
  revealRoyal(room: ActiveRoomState, botId: string): void;
  /** The current seeker (a bot) names who they think holds the next rank. */
  makeGuess(room: ActiveRoomState, botId: string, suspectId: string): Promise<void> | void;
  /** A bot says something at the table. `tell` is how the line reads to others. */
  say(room: ActiveRoomState, bot: ActivePlayerState, text: string, tell?: "deny" | "banter"): void;
  /** Re-send the room state (after a mood change). */
  broadcast(roomCode: string): void;
}

/**
 * Plays every bot seat. After each state change the gateway calls `schedule`;
 * each bot decision is queued once per phase with a pace-dependent, jittered
 * delay and re-checked before it runs, so a stale timer can never act in a
 * newer phase. All timers of a room can be cancelled at once.
 */
export class BotOrchestrator {
  private timers = new Map<string, Map<string, NodeJS.Timeout>>(); // roomCode -> key -> timer
  private done = new Map<string, Set<string>>(); // roomCode -> once-only decisions already taken

  /** True the first time a key is seen for a room (until the room's bots are cleared). */
  private first(roomCode: string, key: string): boolean {
    let set = this.done.get(roomCode);
    if (!set) this.done.set(roomCode, (set = new Set()));
    if (set.has(key)) return false;
    set.add(key);
    return true;
  }

  constructor(private hooks: BotHooks, private rng: Rng = Math.random, private paceScale = 1) {}

  private delay(pace: BotPace | undefined, extra = 1): number {
    const [lo, hi] = BOT_PACE_MS[pace ?? "NORMAL"];
    return Math.round((lo + this.rng() * (hi - lo)) * extra * this.paceScale);
  }

  /** How long a bot takes over its own turn. Always inside the turn clock, or the court would choose for it. */
  private turnDelay(room: ActiveRoomState, extra = 1): number {
    const ms = room.botTurnMs ? room.botTurnMs * this.paceScale : this.delay(room.botPace, extra);
    if (!room.turnEndsAt) return ms;
    return Math.max(0, Math.min(ms, room.turnEndsAt - Date.now() - 1500));
  }

  /** Table talk is spread over the time the seeker spends thinking. */
  private talkDelay(room: ActiveRoomState): number {
    if (!room.botTurnMs) return this.delay(room.botPace, 0.45);
    return Math.round(room.botTurnMs * (0.15 + this.rng() * 0.55) * this.paceScale);
  }

  private queue(room: ActiveRoomState, key: string, ms: number, fn: () => void) {
    let map = this.timers.get(room.roomCode);
    if (!map) this.timers.set(room.roomCode, (map = new Map()));
    if (map.has(key)) return;
    map.set(
      key,
      setTimeout(() => {
        map!.delete(key);
        try {
          fn();
        } catch (err) {
          console.error(`[Bots] ${key} failed in ${room.roomCode}:`, err);
        }
      }, ms)
    );
  }

  /** Cancels every pending bot action of a room. */
  clear(roomCode: string) {
    this.done.delete(roomCode);
    const map = this.timers.get(roomCode);
    if (!map) return;
    for (const t of map.values()) clearTimeout(t);
    this.timers.delete(roomCode);
  }

  shutdown() {
    for (const code of Array.from(this.timers.keys())) this.clear(code);
  }

  pendingCount(roomCode: string): number {
    return this.timers.get(roomCode)?.size ?? 0;
  }

  schedule(room: ActiveRoomState) {
    const players = Array.from(room.players.values());
    if (!players.some((p) => p.isBot)) return;
    // Nobody is watching: let the turn clock play instead of the bots
    if (!players.some((p) => !p.isBot && p.isConnected)) return;

    const round = room.currentRound;
    const actor = room.currentGuesserId ? room.players.get(room.currentGuesserId) : undefined;

    if (room.state === "CHIT_PICKING" && actor?.isBot) {
      const key = `reveal:${round}:${actor.userId}`;
      this.queue(room, key, this.turnDelay(room), () => {
        if (room.state !== "CHIT_PICKING" || room.currentGuesserId !== actor.userId || room.currentRound !== round) return;
        if (!actor.isBot) return; // the human took their seat back
        const role = actor.assignedRole as GameRole;
        actor.botEmotion = "PROUD";
        this.hooks.revealRoyal(room, actor.userId);
        const lines = LINES.reveal[role];
        if (lines && this.rng() < 0.6) this.speak(room, actor, pick(lines, this.rng));
      });
    }

    if (room.state === "GUESSING_PHASE") {
      const hunt = room.huntIndex ?? 0;
      const turn = room.guessCount ?? 0;

      // Hidden bots may talk once per hunt while the seeker deliberates
      for (const p of players) {
        if (!p.isBot || p.userId === room.currentGuesserId || room.confirmedRoleUsers?.has(p.userId)) continue;
        const key = `talk:${round}:${hunt}:${p.userId}`;
        if (!this.first(room.roomCode, key)) continue;
        const holds = !!p.assignedRole && p.assignedRole === room.currentTargetRole;
        const talk = decideTableTalk(p.botDifficulty ?? "MEDIUM", holds, this.rng);
        if (!talk) continue; // stays silent this hunt
        this.queue(room, key, this.talkDelay(room), () => {
          if (room.state !== "GUESSING_PHASE" || room.currentRound !== round || (room.huntIndex ?? 0) !== hunt) return;
          if (room.confirmedRoleUsers?.has(p.userId)) return;
          this.speak(room, p, pick(LINES[talk], this.rng), talk);
        });
      }

      if (actor?.isBot) {
        const key = `guess:${round}:${turn}`;
        if (this.first(room.roomCode, `think:${round}:${turn}`)) {
          actor.botEmotion = "THINKING";
          this.hooks.broadcast(room.roomCode);
          if (this.rng() < 0.3) this.speak(room, actor, pick(LINES.seekerThinking, this.rng));
        }
        // Deliberate a little longer than the table talk takes to arrive
        this.queue(room, key, this.turnDelay(room, 1.6), async () => {
          if (
            room.state !== "GUESSING_PHASE" ||
            room.currentGuesserId !== actor.userId ||
            room.currentRound !== round ||
            (room.guessCount ?? 0) !== turn
          ) {
            return;
          }
          if (!actor.isBot) return; // the human took their seat back
          const suspect = chooseSuspect(buildObservation(room, actor.userId), this.rng);
          if (suspect) await this.hooks.makeGuess(room, actor.userId, suspect);
        });
      }

      // Moods after the last guess: a lucky swap, a lost chit, a find
      const last = room.lastGuess;
      if (last && turn > 0 && this.first(room.roomCode, `mood:${round}:${turn}`)) this.afterGuess(room, last);
    }

    if (room.state === "ROUND_RESULTS" || room.state === "MATCH_FINISHED") {
      const key = `react:${round}:${room.state}`;
      if (this.first(room.roomCode, key)) {
        this.queue(room, key, this.delay(room.botPace, 0.5), () => this.react(room, round));
      }
    }
  }

  /** Public moods (and maybe a line) right after a guess in the chain. */
  private afterGuess(room: ActiveRoomState, last: NonNullable<ActiveRoomState["lastGuess"]>) {
    const guesser = room.players.get(last.guesserId);
    const named = room.players.get(last.suspectId);
    if (last.correct) {
      if (guesser?.isBot) {
        guesser.botEmotion = "PROUD";
        if (this.rng() < 0.4) this.speak(room, guesser, pick(LINES.foundRight, this.rng));
      }
      if (named?.isBot) named.botEmotion = "CALM";
    } else {
      if (guesser?.isBot) {
        guesser.botEmotion = "VEXED";
        if (this.rng() < 0.4) this.speak(room, guesser, pick(LINES.swapped, this.rng));
      }
      if (named?.isBot) {
        named.botEmotion = "DELIGHTED";
        if (this.rng() < 0.35) this.speak(room, named, pick(LINES.swappedIn, this.rng));
      }
    }
  }

  /** Public moods and a line once every chit is on the table. */
  private react(room: ActiveRoomState, round: number) {
    if (room.currentRound !== round || (room.state !== "ROUND_RESULTS" && room.state !== "MATCH_FINISHED")) return;
    const catcher = room.players.get(room.mantriPlayerId ?? "");
    const chor = room.players.get(room.chorPlayerId ?? "");
    for (const p of room.players.values()) {
      if (!p.isBot) continue;
      p.botEmotion = p.assignedRole === "RAJA" || p.assignedRole === "RANI" ? "PROUD" : "CALM";
      if (p === catcher) p.botEmotion = "DELIGHTED";
      if (p === chor) p.botEmotion = "VEXED";
    }
    if (room.state === "MATCH_FINISHED") {
      const winner = room.players.get(room.winnerPlayerId ?? "");
      if (winner?.isBot) {
        winner.botEmotion = "DELIGHTED";
        this.speak(room, winner, pick(LINES.matchWon, this.rng));
      }
    } else if (chor?.isBot && this.rng() < 0.6) {
      this.speak(room, chor, pick(LINES.chorCaught, this.rng));
    }
    this.hooks.broadcast(room.roomCode);
  }

  private speak(room: ActiveRoomState, bot: ActivePlayerState, line: string, tell?: "deny" | "banter") {
    if (tell) {
      // The tell is fixed by what the bot meant to say, even if a flavour model rewords it
      room.roundTells ??= {};
      room.roundTells[bot.userId] = { spoke: true, denied: tell === "deny" };
    }
    const round = room.currentRound;
    const state = room.state;
    flavourLine(bot.username, line).then((text) => {
      if (room.currentRound !== round || room.state !== state) return;
      this.hooks.say(room, bot, text, tell);
    });
  }
}
