import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { GameEngine, type ActiveRoomState, type ActivePlayerState } from "../src/game/GameEngine";
import { RoomManager } from "../src/game/RoomManager";
import { buildObservation, hiddenSuspects } from "../src/bots/observation";
import { BotOrchestrator } from "../src/bots/orchestrator";
import { chooseSuspect, decideTableTalk, readTell, type Rng } from "../src/bots/strategies";
import { LINES } from "../src/bots/personas";
import { BOT_HOSTED_TURN_MS, type BotDifficulty, type GameRole } from "@raja-rani/shared";

/** Small deterministic random source (mulberry32). */
function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRoom(size: number, difficulty: BotDifficulty = "MEDIUM"): ActiveRoomState {
  const players = new Map<string, ActivePlayerState>();
  for (let i = 0; i < size; i++) {
    const id = i === 0 ? "human" : `bot_${i}`;
    players.set(id, {
      userId: id,
      playerCode: `P${i}`,
      username: i === 0 ? "Human" : `Bot ${i}`,
      avatar: "a",
      seat: i,
      isHost: i === 0,
      isReady: true,
      score: 0,
      isConnected: true,
      isBot: i !== 0,
      botDifficulty: difficulty,
    });
  }
  return {
    roomCode: "TEST01",
    isPrivate: true,
    maxPlayers: size,
    hostId: "human",
    state: "LOBBY",
    currentRound: 1,
    totalRounds: 50,
    targetScore: 1e9,
    players,
  };
}

/** Deals and lets the Raja reveal, so the room reaches the first hunt (Raja seeks the Rani). */
function toGuessing(room: ActiveRoomState) {
  GameEngine.beginKulukkal(room, 0);
  GameEngine.startRound(room);
  GameEngine.revealRoyal(room, room.currentGuesserId!);
}

describe("bot observation (anti-cheat)", () => {
  it.each([5, 6, 7])("a %i-seat bot sees only its own chit and public identities", (size) => {
    const room = makeRoom(size);
    toGuessing(room);
    for (const p of room.players.values()) {
      if (!p.isBot) continue;
      const obs = buildObservation(room, p.userId);
      expect(obs.myRole).toBe(p.assignedRole);
      const confirmed = new Set(obs.view.confirmedRoleUsers);
      for (const seen of obs.view.players) {
        if (seen.userId === p.userId) continue;
        // a hidden seat's chit is never in the observation
        if (!confirmed.has(seen.userId)) expect(seen.revealedRole).toBeUndefined();
      }
      expect(obs.view.chorPlayerId).toBeUndefined();
      // nothing in the serialized observation names the hunted Rani's seat
      const rani = GameEngine.findByRole(room, "RANI")!;
      if (rani.userId !== p.userId) expect(JSON.stringify(obs).includes(`"holderId":"${rani.userId}"`)).toBe(false);
      expect(obs.view.players.some((x) => x.revealedRole === "RANI")).toBe(false);
    }
  });

  it("the public room view never carries any hidden chit during play", () => {
    const room = makeRoom(7);
    GameEngine.beginKulukkal(room, 0);
    GameEngine.startRound(room);
    const view = GameEngine.getPublicRoomView(room);
    expect(view.players.every((p) => p.revealedRole === undefined)).toBe(true);
    expect(view.mantriPlayerId).toBeUndefined();
    expect(view.chorPlayerId).toBeUndefined();
  });
});

describe("bot deduction", () => {
  it("bots never waste a guess on a player who took a swapped chit", () => {
    const rng = seeded(3);
    for (let i = 0; i < 300; i++) {
      const level = (["EASY", "MEDIUM", "HARD"] as BotDifficulty[])[i % 3];
      const room = makeRoom(7, level);
      toGuessing(room);
      // force a swap: the Raja names someone who is not the Rani
      const wrong = GameEngine.getEligibleSuspects(room, room.currentGuesserId!).find((p) => p.assignedRole !== "RANI")!;
      const oldRaja = room.currentGuesserId!;
      GameEngine.makeGuess(room, oldRaja, wrong.userId);
      const seeker = room.players.get(room.currentGuesserId!)!;
      seeker.botDifficulty = level;
      expect(chooseSuspect(buildObservation(room, seeker.userId), rng)).not.toBe(oldRaja);
    }
  });

  it("only ever accuses a hidden player other than itself", () => {
    const rng = seeded(7);
    for (let i = 0; i < 200; i++) {
      for (const d of ["EASY", "MEDIUM", "HARD"] as BotDifficulty[]) {
        const room = makeRoom(5 + (i % 3), d);
        toGuessing(room);
        const mantri = room.currentGuesserId!;
        const obs = buildObservation(room, mantri);
        const pick = chooseSuspect(obs, rng)!;
        expect(hiddenSuspects(obs)).toContain(pick);
        expect(pick).not.toBe(mantri);
        expect(room.confirmedRoleUsers!.has(pick)).toBe(false);
      }
    }
  });

  it("table talk keeps its meaning: deny lines read as protests, banter does not", () => {
    for (const l of LINES.deny) expect(readTell(l).denied).toBe(true);
    for (const l of LINES.banter) expect(readTell(l).denied).toBe(false);
  });

  it("reads the table's ready line \"I am not the …!\" as a protest, whichever title is hunted", () => {
    for (const title of ["Rani", "Prince", "Mantri", "Senapathi", "Sipahi", "Chor"]) {
      expect(readTell(`I am not the ${title}!`).denied).toBe(true);
    }
    for (const line of ["You will never guess!", "Meera is the Rani!", "Choose carefully!"]) {
      expect(readTell(line).denied).toBe(false);
    }
  });

  it("HARD bots carry no tell: they talk alike whatever chit they hold", () => {
    const rng = seeded(11);
    const rate = (holds: boolean) => {
      let deny = 0;
      for (let i = 0; i < 4000; i++) if (decideTableTalk("HARD", holds, rng) === "deny") deny++;
      return deny / 4000;
    };
    expect(Math.abs(rate(true) - rate(false))).toBeLessThan(0.04);
  });

  /**
   * Plays whole rounds where every hidden seat is an EASY bot (who protests too
   * much while holding the hunted chit) and every seeker plays at one level.
   * A wrong guess costs the seeker their chit (swap), so fewer wrong guesses per
   * round is better: HARD remembers swaps and learns the court's tells.
   */
  it("skill sanity: HARD makes fewer wrong guesses than MEDIUM, and MEDIUM than EASY", () => {
    const wrongPerRound = (level: BotDifficulty) => {
      const rng = seeded(42);
      const room = makeRoom(6, "EASY");
      let wrong = 0;
      const rounds = 300;
      for (let r = 1; r <= rounds; r++) {
        room.currentRound = r;
        toGuessing(room);
        let hunt = -1;
        let guard = 0;
        while (room.state === "GUESSING_PHASE" && guard++ < 200) {
          if ((room.huntIndex ?? 0) !== hunt) {
            hunt = room.huntIndex ?? 0;
            for (const p of room.players.values()) {
              if (room.confirmedRoleUsers!.has(p.userId)) continue;
              const talk = decideTableTalk("EASY", p.assignedRole === room.currentTargetRole, rng);
              if (talk) room.roundTells![p.userId] = { spoke: true, denied: talk === "deny" };
            }
          }
          const seeker = room.players.get(room.currentGuesserId!)!;
          const own = seeker.botDifficulty;
          seeker.botDifficulty = level;
          const pick = chooseSuspect(buildObservation(room, seeker.userId), rng)!;
          seeker.botDifficulty = own;
          if (!GameEngine.makeGuess(room, seeker.userId, pick).isCorrect) wrong++;
        }
        room.totalRounds = r + 1;
      }
      return wrong / rounds;
    };
    const easy = wrongPerRound("EASY");
    const medium = wrongPerRound("MEDIUM");
    const hard = wrongPerRound("HARD");
    console.log(`[bots] wrong guesses per round vs EASY court: easy ${easy} medium ${medium} hard ${hard}`);
    expect(medium).toBeLessThan(easy);
    expect(hard).toBeLessThan(medium);
  });
});

describe("bot seats in rooms", () => {
  const rm = RoomManager.getInstance();

  const lobby = (max: number): ActiveRoomState => {
    const room = makeRoom(1);
    room.roomCode = `B${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    room.maxPlayers = max;
    return room;
  };

  it("adds bots up to the court size, never beyond", () => {
    const room = lobby(5);
    for (let i = 0; i < 4; i++) rm.addBot(room, {});
    expect(room.players.size).toBe(5);
    expect(() => rm.addBot(room, {})).toThrow(/taken/);
    const bots = Array.from(room.players.values()).filter((p) => p.isBot);
    expect(bots.every((b) => b.isReady && b.userId.startsWith("bot_"))).toBe(true);
    expect(new Set(bots.map((b) => b.username)).size).toBe(4); // unique persona names
  });

  it("fills empty seats, removes bots, and changes their difficulty", () => {
    const room = lobby(7);
    expect(rm.fillWithBots(room, "HARD")).toBe(6);
    expect(rm.botCount(room)).toBe(6);
    const [first] = Array.from(room.players.values()).filter((p) => p.isBot);
    rm.setBotDifficulty(room, first.userId, "EASY");
    expect(room.players.get(first.userId)!.botDifficulty).toBe("EASY");
    rm.removeBot(room, first.userId);
    rm.removeBot(room); // newest
    expect(rm.botCount(room)).toBe(4);
    expect(() => rm.removeBot(room, "bot_missing")).toThrow();
  });

  it("seats a bot exactly where the host asks, and keeps everyone in place when one leaves", () => {
    const room = lobby(6);
    const right = rm.addBot(room, { seat: 5 });
    const far = rm.addBot(room, { seat: 3 });
    expect([right.seat, far.seat]).toEqual([5, 3]);
    expect(() => rm.addBot(room, { seat: 3 })).toThrow(/already taken/);
    expect(() => rm.addBot(room, { seat: 6 })).toThrow(/no such seat/);

    rm.removeBot(room, far.userId);
    expect(room.players.get(right.userId)!.seat).toBe(5);
    expect(rm.fillWithBots(room)).toBe(4); // takes the gaps
    expect(GameEngine.getPublicRoomView(room).players.map((p) => p.seat)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("refuses bot changes once the match is running", () => {
    const room = lobby(5);
    rm.fillWithBots(room);
    room.state = "SHUFFLING";
    expect(() => rm.addBot(room, {})).toThrow();
    expect(() => rm.removeBot(room)).toThrow();
  });

  it("stand-ins only replace disconnected humans and step aside when they return", async () => {
    const room = lobby(5);
    rm.fillWithBots(room);
    room.state = "GUESSING_PHASE";
    const human = room.players.get("human")!;
    expect(() => rm.makeStandIn(room, "human")).toThrow(/disconnected/);
    human.isConnected = false;
    rm.makeStandIn(room, "human");
    expect(human.isBot && human.isStandIn).toBe(true);
    expect(rm.humanCount(room)).toBe(1); // a stand-in still holds a human's seat
  });
});

describe("how long bots take in a hosted match", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** A bot is seeking; returns how long it takes to name someone. */
  const thinkingTime = (setup: (room: ActiveRoomState) => void) => {
    const room = makeRoom(5);
    toGuessing(room);
    room.players.get(room.currentGuesserId!)!.isBot = true;
    room.players.set("watcher", { ...room.players.get("human")!, userId: "watcher", isBot: false });
    setup(room);
    const start = Date.now();
    let took = -1;
    const bots = new BotOrchestrator({
      revealRoyal: () => undefined,
      makeGuess: () => void (took = Date.now() - start),
      say: () => undefined,
      broadcast: () => undefined,
    });
    bots.schedule(room);
    vi.advanceTimersByTime(60000);
    bots.shutdown();
    return took;
  };

  it("takes 20 seconds over a turn", () => {
    expect(
      thinkingTime((room) => {
        room.botTurnMs = BOT_HOSTED_TURN_MS;
        room.turnEndsAt = Date.now() + 30000;
      })
    ).toBe(20000);
  });

  it("still answers before the turn clock when it takes over late", () => {
    expect(
      thinkingTime((room) => {
        room.botTurnMs = BOT_HOSTED_TURN_MS;
        room.turnEndsAt = Date.now() + 12000;
      })
    ).toBe(10500);
  });

  it("leaves the quick pace of solo play alone", () => {
    expect(thinkingTime((room) => (room.botPace = "NORMAL"))).toBeLessThan(5000);
  });
});
