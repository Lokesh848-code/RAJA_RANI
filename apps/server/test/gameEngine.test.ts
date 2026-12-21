import { describe, it, expect } from "vitest";
import { GameEngine, ActiveRoomState, ActivePlayerState } from "../src/game/GameEngine";
import { ROLES_BY_PLAYER_COUNT, DEFAULT_ROLE_CONFIGS, GameRole } from "@raja-rani/shared";

// Builds a room with one player per role; user ids are `u_<ROLE>`
function makeRoom(roles: readonly GameRole[]): ActiveRoomState {
  const players = new Map<string, ActivePlayerState>();
  roles.forEach((r, idx) => {
    players.set(`u_${r}`, {
      userId: `u_${r}`,
      playerCode: `P${idx}`,
      username: `User_${r}`,
      avatar: "avatar_1",
      isHost: idx === 0,
      isReady: true,
      score: 0,
      isConnected: true,
    });
  });
  return {
    roomCode: "TEST01",
    isPrivate: false,
    maxPlayers: roles.length,
    hostId: `u_${roles[0]}`,
    state: "SHUFFLING",
    currentRound: 1,
    totalRounds: 5,
    targetScore: 999999,
    players,
  };
}

// Deals the given roles in order (no shuffle) and sets up the reveal phase
function dealFixed(room: ActiveRoomState, roles: readonly GameRole[]) {
  const original = GameEngine.distributeChits;
  GameEngine.distributeChits = () => [...roles];
  try {
    GameEngine.startRound(room);
  } finally {
    GameEngine.distributeChits = original;
  }
}

const role = (room: ActiveRoomState, id: string) => room.players.get(id)!.assignedRole;

describe("Roster", () => {
  it("uses the 7-character hierarchy and points", () => {
    const pts = Object.fromEntries(Object.values(DEFAULT_ROLE_CONFIGS).map((c) => [c.id, c.points]));
    expect(pts).toEqual({
      RAJA: 1000,
      RANI: 900,
      PRINCE: 850,
      MANTRI: 800,
      SENAPATHI: 700,
      SIPAHI: 500,
      CHOR: 0,
    });
  });

  it("drops the Prince, then the Senapathi, in smaller courts", () => {
    expect([...ROLES_BY_PLAYER_COUNT[5]].sort()).toEqual(["CHOR", "MANTRI", "RAJA", "RANI", "SIPAHI"]);
    expect([...ROLES_BY_PLAYER_COUNT[6]].sort()).toEqual(["CHOR", "MANTRI", "RAJA", "RANI", "SENAPATHI", "SIPAHI"]);
    expect(ROLES_BY_PLAYER_COUNT[7]).toHaveLength(7);
    [5, 6, 7].forEach((count) => {
      expect(GameEngine.distributeChits(count).sort()).toEqual([...ROLES_BY_PLAYER_COUNT[count]].sort());
    });
  });
});

describe("Raja's reveal", () => {
  it("keeps every chit secret right after the deal", () => {
    const roles = ROLES_BY_PLAYER_COUNT[5];
    const room = makeRoom(roles);
    dealFixed(room, roles);
    const view = GameEngine.getPublicRoomView(room);
    view.players.forEach((p) => expect(p.revealedRole).toBeUndefined());
    expect(view.kingPlayerId).toBeUndefined();
    expect(view.mantriPlayerId).toBeUndefined();
    expect(view.chorPlayerId).toBeUndefined();
  });

  it("only the Raja reveals, then he must find the Rani", () => {
    const roles = ROLES_BY_PLAYER_COUNT[7];
    const room = makeRoom(roles);
    dealFixed(room, roles);
    expect(room.currentGuesserId).toBe("u_RAJA");
    expect(() => GameEngine.revealRoyal(room, "u_RANI")).toThrow();
    GameEngine.revealRoyal(room, "u_RAJA");
    expect(room.state).toBe("GUESSING_PHASE");
    expect(room.currentGuesserId).toBe("u_RAJA");
    expect(room.currentTargetRole).toBe("RANI");
    const view = GameEngine.getPublicRoomView(room);
    expect(view.players.find((p) => p.userId === "u_RAJA")!.revealedRole).toBe("RAJA");
    expect(view.players.filter((p) => p.revealedRole)).toHaveLength(1);
  });
});

describe("The chain hunt", () => {
  it("a right guess locks the seeker in and passes the hunt to the found player", () => {
    const roles = ROLES_BY_PLAYER_COUNT[7];
    const room = makeRoom(roles);
    dealFixed(room, roles);
    GameEngine.revealRoyal(room, "u_RAJA");

    const r = GameEngine.makeGuess(room, "u_RAJA", "u_RANI");
    expect(r.outcome).toBe("FOUND");
    expect(room.currentGuesserId).toBe("u_RANI");
    expect(room.currentTargetRole).toBe("PRINCE");
    expect(room.confirmedRoleUsers!.has("u_RAJA")).toBe(true);
    expect(room.confirmedRoleUsers!.has("u_RANI")).toBe(true);
    expect(() => GameEngine.makeGuess(room, "u_RANI", "u_RAJA")).toThrow(/confirmed/);
    expect(() => GameEngine.makeGuess(room, "u_RAJA", "u_PRINCE")).toThrow(/turn/);
  });

  it("a wrong guess swaps the two chits and the named player hunts on", () => {
    const roles = ROLES_BY_PLAYER_COUNT[5];
    const room = makeRoom(roles);
    dealFixed(room, roles);
    GameEngine.revealRoyal(room, "u_RAJA");

    const r = GameEngine.makeGuess(room, "u_RAJA", "u_SIPAHI");
    expect(r.outcome).toBe("SWAPPED");
    expect(role(room, "u_SIPAHI")).toBe("RAJA"); // the named player now holds the Raja chit
    expect(role(room, "u_RAJA")).toBe("SIPAHI"); // the old Raja took the Sipahi chit
    expect(room.currentGuesserId).toBe("u_SIPAHI");
    expect(room.currentTargetRole).toBe("RANI"); // still hunting the Rani
    expect(room.kingPlayerId).toBe("u_SIPAHI");

    const view = GameEngine.getPublicRoomView(room);
    const seen = (id: string) => view.players.find((p) => p.userId === id)!.revealedRole;
    expect(seen("u_SIPAHI")).toBe("RAJA");
    expect(seen("u_RAJA")).toBeUndefined(); // back in hiding with an unknown chit
    expect(view.confirmedRoleUsers).toEqual(["u_SIPAHI"]);
    expect(view.clearedUserIds).toEqual(["u_RAJA"]); // known not to hold the Rani
  });

  it("the hunted chit never moves while it is being hunted", () => {
    for (let trial = 0; trial < 200; trial++) {
      const roles = ROLES_BY_PLAYER_COUNT[5 + (trial % 3)];
      const room = makeRoom(roles);
      room.currentRound = 1;
      GameEngine.startRound(room);
      GameEngine.revealRoyal(room, room.currentGuesserId!);
      let guard = 0;
      while (room.state === "GUESSING_PHASE" && guard++ < 500) {
        const target = room.currentTargetRole!;
        const holder = GameEngine.findByRole(room, target)!.userId;
        const options = GameEngine.getEligibleSuspects(room, room.currentGuesserId!);
        const pick = options[Math.floor(Math.random() * options.length)];
        GameEngine.makeGuess(room, room.currentGuesserId!, pick.userId);
        if (room.state === "GUESSING_PHASE" && room.currentTargetRole === target) {
          expect(GameEngine.findByRole(room, target)!.userId).toBe(holder);
        }
      }
      expect(room.state).not.toBe("GUESSING_PHASE");
    }
  });

  it("finds the last rank at once when only one hidden chit is left", () => {
    const roles = ROLES_BY_PLAYER_COUNT[5]; // RAJA RANI MANTRI SIPAHI CHOR
    const room = makeRoom(roles);
    dealFixed(room, roles);
    GameEngine.revealRoyal(room, "u_RAJA");
    GameEngine.makeGuess(room, "u_RAJA", "u_RANI");
    GameEngine.makeGuess(room, "u_RANI", "u_MANTRI");
    // The Mantri hunts the Sipahi among two hidden players
    expect(room.currentTargetRole).toBe("SIPAHI");
    const r = GameEngine.makeGuess(room, "u_MANTRI", "u_SIPAHI");
    // Only the Chor is left, so the Sipahi catches him straight away
    expect(r.outcome).toBe("ROUND_OVER");
    expect(r.roundResult!.chorId).toBe("u_CHOR");
    expect(r.roundResult!.mantriId).toBe("u_SIPAHI");
  });

  it("scores every player the chit they hold when the Chor is caught", () => {
    const roles = ROLES_BY_PLAYER_COUNT[6];
    const room = makeRoom(roles);
    dealFixed(room, roles);
    GameEngine.revealRoyal(room, "u_RAJA");
    GameEngine.makeGuess(room, "u_RAJA", "u_MANTRI"); // wrong: Mantri takes the Raja chit
    expect(room.currentGuesserId).toBe("u_MANTRI");
    GameEngine.makeGuess(room, "u_MANTRI", "u_RANI"); // right: the new Raja found the Rani
    GameEngine.makeGuess(room, "u_RANI", "u_RAJA"); // right: the old Raja now holds the Mantri chit
    expect(room.currentTargetRole).toBe("SENAPATHI");
    expect(GameEngine.makeGuess(room, "u_RAJA", "u_SENAPATHI").outcome).toBe("FOUND");
    // The Senapathi finds the Sipahi; only the Chor is left, so he is caught at once
    const r = GameEngine.makeGuess(room, "u_SENAPATHI", "u_SIPAHI");
    expect(r.outcome).toBe("ROUND_OVER");
    const s = r.roundResult!.scores;
    expect(s.u_MANTRI).toBe(1000); // lucky swap: now the Raja
    expect(s.u_RANI).toBe(900);
    expect(s.u_RAJA).toBe(800); // ended the round holding the Mantri chit
    expect(s.u_SENAPATHI).toBe(700);
    expect(s.u_SIPAHI).toBe(500);
    expect(s.u_CHOR).toBe(0);
    expect(room.state).toBe("ROUND_RESULTS");
    const view = GameEngine.getPublicRoomView(room);
    expect(view.players.every((p) => p.revealedRole)).toBe(true);
    expect(view.chorPlayerId).toBe("u_CHOR");
  });

  it("ends the match once the target score is reached", () => {
    const roles = ROLES_BY_PLAYER_COUNT[5];
    const room = makeRoom(roles);
    room.targetScore = 1000;
    dealFixed(room, roles);
    GameEngine.revealRoyal(room, "u_RAJA");
    GameEngine.makeGuess(room, "u_RAJA", "u_RANI");
    GameEngine.makeGuess(room, "u_RANI", "u_MANTRI");
    const r = GameEngine.makeGuess(room, "u_MANTRI", "u_SIPAHI");
    expect(r.isMatchFinished).toBe(true);
    expect(room.state).toBe("MATCH_FINISHED");
    expect(room.winnerPlayerId).toBe("u_RAJA");
  });
});
