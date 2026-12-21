import { describe, it, expect } from "vitest";
import { GameEngine, ActiveRoomState, ActivePlayerState } from "../src/game/GameEngine";
import { GameRole } from "@raja-rani/shared";

function makeRoom(roles: GameRole[]): ActiveRoomState {
  const players = new Map<string, ActivePlayerState>();
  roles.forEach((role, idx) => {
    const id = `u${idx + 1}`;
    players.set(id, {
      userId: id,
      playerCode: `P${idx}`,
      username: `Player${idx + 1}`,
      avatar: "avatar_1",
      isHost: idx === 0,
      isReady: true,
      score: 0,
      assignedRole: role,
      revealedRole: role,
      isConnected: true,
    });
  });
  return {
    roomCode: "KULU01",
    isPrivate: false,
    maxPlayers: roles.length,
    hostId: "u1",
    state: "ROUND_RESULTS",
    currentRound: 2,
    totalRounds: 5,
    targetScore: 99999,
    players,
  };
}

describe("Kulukkal (shuffle) phase", () => {
  it("collects every chit back and exposes a synced shuffle descriptor", () => {
    const room = makeRoom(["RAJA", "RANI", "MANTRI", "SIPAHI", "CHOR"]);
    room.chorPlayerId = "u5";

    GameEngine.beginKulukkal(room, 5000);

    expect(room.state).toBe("SHUFFLING");
    for (const p of room.players.values()) {
      expect(p.assignedRole).toBeUndefined();
      expect(p.revealedRole).toBeUndefined();
      expect(GameEngine.getPrivateChit(p)).toBeNull();
    }
    expect(room.chorPlayerId).toBeUndefined();

    const view = GameEngine.getPublicRoomView(room);
    expect(view.kulukkal?.round).toBe(2);
    expect(view.kulukkal?.durationMs).toBe(5000);
    expect(view.kulukkal?.remainingMs).toBeGreaterThan(4000);
    expect(view.kulukkal?.remainingMs).toBeLessThanOrEqual(5000);
    expect(Number.isInteger(view.kulukkal?.seed)).toBe(true);
  });

  it("deals fresh chits after the shuffle and drops the shuffle descriptor", () => {
    const room = makeRoom(["RAJA", "RANI", "MANTRI", "SENAPATHI", "SIPAHI", "CHOR"]);
    GameEngine.beginKulukkal(room, 1000);
    GameEngine.startRound(room);

    expect(room.state).toBe("CHIT_PICKING");
    expect(GameEngine.getPublicRoomView(room).kulukkal).toBeUndefined();
    const dealt = Array.from(room.players.values()).map((p) => p.assignedRole).sort();
    expect(dealt).toEqual(["CHOR", "MANTRI", "RAJA", "RANI", "SENAPATHI", "SIPAHI"]);
  });

  it("marks the round as a successful catch when the Mantri names the Chor", () => {
    const room = makeRoom(["RAJA", "RANI", "MANTRI", "SIPAHI", "CHOR"]);
    room.state = "GUESSING_PHASE";
    room.mantriPlayerId = "u3";
    room.chorPlayerId = "u5";
    room.confirmedRoleUsers = new Set(["u1", "u2", "u3"]);
    room.currentGuesserId = "u3";
    room.currentGuesserRole = "MANTRI";
    room.currentTargetRole = "CHOR";

    GameEngine.makeMantriGuess(room, "u3", "u5");

    expect(room.state).toBe("ROUND_RESULTS");
    expect(room.lastGuessCorrect).toBe(true);
    expect(room.suspectPlayerId).toBe("u5");
    const chor = GameEngine.getPublicRoomView(room).players.find((p) => p.userId === "u5");
    expect(chor?.revealedRole).toBe("CHOR");
  });

  it("lists only unconfirmed players other than the guesser as eligible suspects", () => {
    const room = makeRoom(["RAJA", "RANI", "MANTRI", "SIPAHI", "CHOR"]);
    room.confirmedRoleUsers = new Set(["u2"]);
    const ids = GameEngine.getEligibleSuspects(room, "u3").map((p) => p.userId).sort();
    expect(ids).toEqual(["u1", "u4", "u5"]);
  });
});
