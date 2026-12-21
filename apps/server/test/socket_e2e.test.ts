import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer } from "http";
import { Server } from "socket.io";
import { io as ioc, Socket as ClientSocket } from "socket.io-client";
import { prisma } from "../src/db";
import { setupSocketGateway } from "../src/socket/gateway";
import { RoomManager } from "../src/game/RoomManager";
import { generateSessionToken } from "../src/utils/crypto";
import bcrypt from "bcryptjs";

describe("Socket.IO Multiplayer E2E Game Flow Test", () => {
  let ioServer: Server;
  let httpServer: any;
  let port: number;

  const users: Array<{ id: string; username: string; token: string; socket?: ClientSocket }> = [];

  beforeAll(async () => {
    // Spin up isolated test server
    httpServer = createServer();
    ioServer = new Server(httpServer);
    setupSocketGateway(ioServer as any, { kulukkalMs: 300, roundReviewMs: 300, turnMs: 0 });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        port = httpServer.address().port;
        resolve();
      });
    });

    const passHash = await bcrypt.hash("pass123", 10);

    // Create 5 distinct players in SQLite
    for (let i = 1; i <= 5; i++) {
      const u = await prisma.user.upsert({
        where: { email: `e2e_player_${i}@rajaranionline.com` },
        update: {},
        create: {
          username: `E2EPlayer${i}`,
          email: `e2e_player_${i}@rajaranionline.com`,
          passwordHash: passHash,
          playerCode: `RRE2E0${i}`,
          avatar: "avatar_1",
        },
      });

      const token = generateSessionToken();
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 1);

      await prisma.session.create({
        data: { userId: u.id, token, expiresAt },
      });

      users.push({ id: u.id, username: u.username, token });
    }
  });

  afterAll(async () => {
    users.forEach((u) => u.socket?.disconnect());
    ioServer.close();
    httpServer.close();
  });

  it("should connect 5 distinct clients, form room, ready up, and start round with private chits", async () => {
    // 1. Host creates room via RoomManager
    const roomManager = RoomManager.getInstance();
    const room = await roomManager.createRoom(
      { id: users[0].id, username: users[0].username, playerCode: "RRE2E01", avatar: "avatar_1" },
      { maxPlayers: 5, isPrivate: true, targetScore: 3000, roundsToPlay: 3 }
    );

    expect(room.roomCode).toBeDefined();

    // 2. Connect all 5 sockets with their respective session tokens
    for (const u of users) {
      u.socket = ioc(`http://localhost:${port}`, {
        auth: { token: u.token },
        transports: ["websocket"],
      });

      await new Promise<void>((resolve) => {
        u.socket!.on("connect", () => resolve());
      });
    }

    // 3. All 5 join the room
    const roomStates: any[] = [];
    users.forEach((u, idx) => {
      u.socket!.emit("room:join", room.roomCode);
      u.socket!.on("room:state", (state: any) => {
        roomStates[idx] = state;
      });
    });

    // Wait for all to join
    await new Promise((r) => setTimeout(r, 800));

    // 4. Players 2-5 mark ready
    for (let i = 1; i < 5; i++) {
      users[i].socket!.emit("room:toggle-ready");
    }

    await new Promise((r) => setTimeout(r, 600));

    // 5. Host starts game
    const chitsReceived: Record<string, any> = {};
    users.forEach((u) => {
      u.socket!.on("game:chit-assigned", (chit: any) => {
        chitsReceived[u.id] = chit;
      });
    });

    users[0].socket!.emit("room:start-game");

    await new Promise((r) => setTimeout(r, 1000));

    // Verify all 5 received their private chits
    expect(Object.keys(chitsReceived)).toHaveLength(5);

    // Verify roles distributed match 5-player role set
    const assignedRoles = Object.values(chitsReceived).map((c) => c.role);
    expect(assignedRoles.sort()).toEqual(["CHOR", "MANTRI", "RAJA", "RANI", "SIPAHI"]);

    // 6. Only the Raja may reveal
    const idOf = (role: string) => Object.keys(chitsReceived).find((uid) => chitsReceived[uid].role === role)!;
    const socketOf = (uid: string) => users.find((u) => u.id === uid)!.socket!;
    const kingUserId = idOf("RAJA");
    const raniUserId = idOf("RANI");
    const mantriUserId = idOf("MANTRI");
    const sipahiUserId = idOf("SIPAHI");
    const chorUserId = idOf("CHOR");

    let latest: any = null;
    users[0].socket!.on("room:state", (s: any) => (latest = s));

    const raniErrors: string[] = [];
    socketOf(raniUserId).on("error:message", (e: any) => raniErrors.push(e.message));
    socketOf(raniUserId).emit("game:reveal-royal");
    await new Promise((r) => setTimeout(r, 400));
    expect(raniErrors.length).toBe(1);

    socketOf(kingUserId).emit("game:reveal-royal");
    await new Promise((r) => setTimeout(r, 400));
    expect(latest.state).toBe("GUESSING_PHASE");
    expect(latest.currentGuesserId).toBe(kingUserId);
    expect(latest.currentTargetRole).toBe("RANI");

    // 7. Wrong guess: the Raja names the Sipahi, and their chits are swapped
    socketOf(kingUserId).emit("game:make-guess", sipahiUserId);
    await new Promise((r) => setTimeout(r, 500));
    expect(latest.currentGuesserId).toBe(sipahiUserId);
    expect(latest.currentTargetRole).toBe("RANI");
    expect(chitsReceived[sipahiUserId].role).toBe("RAJA");
    expect(chitsReceived[kingUserId].role).toBe("SIPAHI");

    // 8. The new Raja finds the Rani; the Rani finds the Mantri; the Mantri the Sipahi (old Raja)
    let roundResultReceived: any = null;
    socketOf(kingUserId).on("game:round-ended", (res: any) => (roundResultReceived = res));
    socketOf(sipahiUserId).emit("game:make-guess", raniUserId);
    await new Promise((r) => setTimeout(r, 400));
    expect(latest.currentGuesserId).toBe(raniUserId);
    expect(latest.currentTargetRole).toBe("MANTRI");
    socketOf(raniUserId).emit("game:make-guess", mantriUserId);
    await new Promise((r) => setTimeout(r, 400));
    expect(latest.currentTargetRole).toBe("SIPAHI");
    socketOf(mantriUserId).emit("game:make-guess", kingUserId);
    await new Promise((r) => setTimeout(r, 1000));

    // Only the Chor was left: the Sipahi catches him and the round is scored
    expect(roundResultReceived).toBeDefined();
    expect(roundResultReceived.chorId).toBe(chorUserId);
    expect(roundResultReceived.scores[sipahiUserId]).toBe(1000);
    expect(roundResultReceived.scores[raniUserId]).toBe(900);
    expect(roundResultReceived.scores[mantriUserId]).toBe(800);
    expect(roundResultReceived.scores[kingUserId]).toBe(500);
    expect(roundResultReceived.scores[chorUserId]).toBe(0);
  }, 20000);
});
