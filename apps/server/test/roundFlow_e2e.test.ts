import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer } from "http";
import { Server } from "socket.io";
import { io as ioc, Socket as ClientSocket } from "socket.io-client";
import { prisma } from "../src/db";
import { setupSocketGateway } from "../src/socket/gateway";
import { RoomManager } from "../src/game/RoomManager";
import { generateSessionToken } from "../src/utils/crypto";
import bcrypt from "bcryptjs";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Plays a whole round with nobody acting: the turn timer must drive the game,
// and every round must begin with a kulukkal shuffle.
describe("Round flow: kulukkal every round + turn timer", () => {
  let ioServer: Server;
  let httpServer: any;
  let port: number;
  let gateway: ReturnType<typeof setupSocketGateway>;
  const users: Array<{ id: string; username: string; token: string; socket?: ClientSocket }> = [];

  beforeAll(async () => {
    httpServer = createServer();
    ioServer = new Server(httpServer);
    gateway = setupSocketGateway(ioServer as any, { kulukkalMs: 250, roundReviewMs: 250, turnMs: 120 });
    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        port = httpServer.address().port;
        resolve();
      });
    });

    const passHash = await bcrypt.hash("pass123", 4);
    for (let i = 1; i <= 5; i++) {
      const u = await prisma.user.upsert({
        where: { email: `flow_player_${i}@rajaranionline.com` },
        update: {},
        create: {
          username: `FlowPlayer${i}`,
          email: `flow_player_${i}@rajaranionline.com`,
          passwordHash: passHash,
          playerCode: `RRFLW0${i}`,
          avatar: "avatar_1",
        },
      });
      const token = generateSessionToken();
      const expiresAt = new Date(Date.now() + 86400000);
      await prisma.session.create({ data: { userId: u.id, token, expiresAt } });
      users.push({ id: u.id, username: u.username, token });
    }
  });

  afterAll(async () => {
    users.forEach((u) => u.socket?.disconnect());
    gateway.shutdown();
    ioServer.close();
    httpServer.close();
  });

  it("shuffles before each round and auto-plays idle turns", async () => {
    const room = await RoomManager.getInstance().createRoom(
      { id: users[0].id, username: users[0].username, playerCode: "RRFLW01", avatar: "avatar_1" },
      { maxPlayers: 5, isPrivate: true, targetScore: 999999, roundsToPlay: 2 }
    );

    const states: string[] = [];
    const kulukkalRounds = new Set<number>();
    let hostState: any = null;

    for (const u of users) {
      u.socket = ioc(`http://localhost:${port}`, { auth: { token: u.token }, transports: ["websocket"] });
      await new Promise<void>((resolve) => u.socket!.on("connect", () => resolve()));
    }
    users[0].socket!.on("room:state", (s: any) => {
      hostState = s;
      if (states[states.length - 1] !== s.state) states.push(s.state);
      if (s.state === "SHUFFLING") {
        expect(s.kulukkal).toBeDefined();
        kulukkalRounds.add(s.kulukkal.round);
      }
    });

    for (const u of users) u.socket!.emit("room:join", room.roomCode);
    await wait(500);
    for (let i = 1; i < 5; i++) users[i].socket!.emit("room:toggle-ready");
    await wait(300);

    let chitsDuringShuffle = 0;
    users.forEach((u) =>
      u.socket!.on("game:chit-assigned", () => {
        if (hostState?.state === "SHUFFLING") chitsDuringShuffle++;
      })
    );

    users[0].socket!.emit("room:start-game");

    // Nobody plays: timers reveal the Raja and make guesses until both rounds finish
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline && hostState?.state !== "MATCH_FINISHED") {
      await wait(100);
    }

    expect(hostState?.state).toBe("MATCH_FINISHED");
    expect(kulukkalRounds.has(1)).toBe(true);
    expect(kulukkalRounds.has(2)).toBe(true);
    expect(chitsDuringShuffle).toBe(0);
    // Order of phases for the first round
    expect(states.slice(0, 5)).toEqual(["LOBBY", "SHUFFLING", "CHIT_PICKING", "GUESSING_PHASE", "ROUND_RESULTS"]);
    expect(states).toContain("SHUFFLING");
  }, 25000);

  it("rejects malformed socket payloads without crashing", async () => {
    const sock = users[1].socket!;
    const errors: string[] = [];
    sock.on("error:message", (e: any) => errors.push(e.code));
    sock.emit("room:join", { evil: true } as any);
    sock.emit("game:make-guess", 12345 as any);
    sock.emit("room:send-chat", null as any);
    await wait(300);
    expect(errors.length).toBeGreaterThanOrEqual(1);
    expect(sock.connected).toBe(true);
  });
});
