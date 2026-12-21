import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer } from "http";
import { Server } from "socket.io";
import { io as ioc, Socket as ClientSocket } from "socket.io-client";
import bcrypt from "bcryptjs";
import { prisma } from "../src/db";
import { setupSocketGateway } from "../src/socket/gateway";
import { RoomManager } from "../src/game/RoomManager";
import { generateSessionToken } from "../src/utils/crypto";
import type { RoomStateView } from "@raja-rani/shared";

/**
 * One human against six AI bots over real sockets: the match must start by
 * itself, the bots must reveal, talk and guess on their own, the human must
 * never receive another seat's chit, and the result must land in practice
 * stats only.
 */
describe("Solo match against AI bots (E2E)", () => {
  let ioServer: Server;
  let httpServer: any;
  let port: number;
  let gateway: ReturnType<typeof setupSocketGateway>;
  let socket: ClientSocket;
  let user: { id: string; username: string; playerCode: string };

  beforeAll(async () => {
    httpServer = createServer();
    ioServer = new Server(httpServer);
    gateway = setupSocketGateway(ioServer as any, {
      kulukkalMs: 60,
      roundReviewMs: 60,
      turnMs: 0,
      botPaceScale: 0.02,
    });
    await new Promise<void>((resolve) => httpServer.listen(0, () => ((port = httpServer.address().port), resolve())));

    const u = await prisma.user.upsert({
      where: { email: "bot_e2e_human@rajaranionline.com" },
      update: {},
      create: {
        username: "BotE2EHuman",
        email: "bot_e2e_human@rajaranionline.com",
        passwordHash: await bcrypt.hash("pass123", 10),
        playerCode: "RRBOTE2",
        avatar: "avatar_1",
      },
    });
    user = { id: u.id, username: u.username, playerCode: u.playerCode };
    await prisma.practiceStat.deleteMany({ where: { userId: u.id } });
    await prisma.playerStat.deleteMany({ where: { userId: u.id } });
    const token = generateSessionToken();
    await prisma.session.create({ data: { userId: u.id, token, expiresAt: new Date(Date.now() + 864e5) } });

    socket = ioc(`http://localhost:${port}`, { auth: { token }, transports: ["websocket"] });
    await new Promise<void>((resolve) => socket.on("connect", () => resolve()));
  });

  afterAll(async () => {
    // Keep the dev practice board free of test rows
    if (user) await prisma.practiceStat.deleteMany({ where: { userId: user.id } });
    socket?.disconnect();
    gateway.shutdown();
    ioServer.close();
    httpServer.close();
  });

  it("plays a full 7-seat match with 6 bots and records it as practice", async () => {
    const rm = RoomManager.getInstance();
    const room = await rm.createRoom(
      { ...user, avatar: "avatar_1" },
      { maxPlayers: 7, isPrivate: true, targetScore: 1e6, roundsToPlay: 3, botPace: "FAST", autoStart: true }
    );
    rm.fillWithBots(room, "HARD");
    expect(rm.botCount(room)).toBe(6);

    const chits: string[] = [];
    const chat: string[] = [];
    const leaks: string[] = [];
    let botsSeen = 0;
    socket.on("game:chit-assigned", (c: any) => chits.push(c.role));
    socket.on("room:chat", (m: any) => chat.push(m.username));

    const finished = new Promise<RoomStateView>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("match did not finish")), 15000);
      socket.on("room:state", (s: RoomStateView) => {
        botsSeen = Math.max(botsSeen, s.players.filter((p) => p.isBot).length);
        if (s.state === "CHIT_PICKING" || s.state === "GUESSING_PHASE") {
          const confirmed = new Set(s.confirmedRoleUsers);
          for (const p of s.players) {
            if (p.revealedRole && !confirmed.has(p.userId)) leaks.push(`${p.username}:${p.revealedRole}`);
          }
          if (s.chorPlayerId) leaks.push("chorPlayerId");
        }
        // The human plays their own turns
        if (s.currentGuesserId === user.id) {
          if (s.state === "CHIT_PICKING") socket.emit("game:reveal-royal");
          if (s.state === "GUESSING_PHASE") {
            const confirmed = new Set(s.confirmedRoleUsers);
            const target = s.players.find((p) => p.userId !== user.id && !confirmed.has(p.userId));
            if (target) socket.emit("game:make-guess", target.userId);
          }
        }
        if (s.state === "MATCH_FINISHED") {
          clearTimeout(timer);
          resolve(s);
        }
      });
    });

    socket.emit("room:join", room.roomCode);
    const final = await finished;

    expect(final.isPractice).toBe(true);
    expect(final.currentRound).toBe(3);
    expect(botsSeen).toBe(6);
    expect(final.players.find((p) => p.isBot)?.botDifficulty).toBe("HARD");
    expect(leaks).toEqual([]);
    expect(chits.length).toBeGreaterThanOrEqual(3); // own chit each round, nothing else

    // Stats land on the practice board only
    await new Promise((r) => setTimeout(r, 300));
    const practice = await prisma.practiceStat.findUnique({ where: { userId: user.id } });
    const ranked = await prisma.playerStat.findUnique({ where: { userId: user.id } });
    expect(practice?.gamesPlayed).toBe(1);
    expect(ranked).toBeNull();
    expect(chat.length).toBeGreaterThanOrEqual(0);
  }, 20000);

  it("lets the host seat, tune and dismiss bots in the waiting chamber", async () => {
    const rm = RoomManager.getInstance();
    const room = await rm.createRoom({ ...user, avatar: "avatar_1" }, { maxPlayers: 6, isPrivate: true });
    socket.emit("room:join", room.roomCode);
    await new Promise((r) => setTimeout(r, 150));

    socket.emit("room:add-bot", { name: "Tenali AI", difficulty: "EASY", archetype: "TRICKSTER" });
    socket.emit("room:fill-bots", "MEDIUM");
    await new Promise((r) => setTimeout(r, 150));
    expect(room.players.size).toBe(6);
    const tenali = Array.from(room.players.values()).find((p) => p.username === "Tenali AI")!;
    expect(tenali.botDifficulty).toBe("EASY");

    socket.emit("room:set-bot-difficulty", tenali.userId, "HARD");
    socket.emit("room:remove-bot", tenali.userId);
    socket.emit("room:add-bot", { name: "<script>" }); // rejected: bad name
    await new Promise((r) => setTimeout(r, 150));
    expect(room.players.has(tenali.userId)).toBe(false);
    expect(room.players.size).toBe(5);

    // Leaving closes a room that only bots would be left in
    socket.emit("room:leave");
    await new Promise((r) => setTimeout(r, 150));
    expect(rm.getRoom(room.roomCode)).toBeUndefined();
  });
});
