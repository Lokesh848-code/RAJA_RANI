import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import type { AddressInfo } from "net";
import request from "supertest";
import { io as ioc, Socket as ClientSocket } from "socket.io-client";
import type { RoomStateView } from "@raja-rani/shared";
import { prisma } from "../src/db";
import { generateSessionToken } from "../src/utils/crypto";

/**
 * Quick matchmaking over the real API and real sockets: enough waiting players must be
 * seated together, told where to go, and the match must begin once they have all arrived.
 */
process.env.GATHER_MS = "2000";
process.env.KULUKKAL_MS = "60";

interface Player {
  id: string;
  cookie: string;
  token: string;
}

let app: typeof import("../src/index").app;
let server: typeof import("../src/index").server;
let io: typeof import("../src/index").io;
let rooms: import("../src/game/RoomManager").RoomManager;
let port: number;
const sockets: ClientSocket[] = [];
let made = 0;

async function newPlayers(count: number): Promise<Player[]> {
  const run = Math.random().toString(36).slice(2, 8);
  return Promise.all(
    Array.from({ length: count }, async () => {
      const name = `mm_${run}_${++made}`;
      const token = generateSessionToken();
      const user = await prisma.user.create({
        data: {
          username: name,
          email: `${name}@rajaranionline.com`,
          passwordHash: "unused",
          playerCode: `MM${run}${made}`.toUpperCase(),
          avatar: "raja_1",
          sessions: { create: { token, expiresAt: new Date(Date.now() + 864e5) } },
        },
      });
      return { id: user.id, cookie: `session_token=${token}`, token };
    })
  );
}

const seek = (p: Player, groupSize = 5) => request(app).post("/api/matchmaking/join").set("Cookie", p.cookie).send({ groupSize });
const cancel = (p: Player) => request(app).post("/api/matchmaking/cancel").set("Cookie", p.cookie).send({});

/** Sits down at a table and keeps the latest state it is shown. */
async function arrive(p: Player, roomCode: string) {
  const socket = ioc(`http://localhost:${port}`, { auth: { token: p.token }, transports: ["websocket"], forceNew: true });
  sockets.push(socket);
  const seat = { socket, state: undefined as RoomStateView | undefined };
  socket.on("room:state", (s: RoomStateView) => (seat.state = s));
  await new Promise<void>((resolve) => socket.on("connect", () => resolve()));
  socket.emit("room:join", roomCode);
  return seat;
}

describe("Quick matchmaking (E2E)", () => {
  beforeAll(async () => {
    ({ app, server, io } = await import("../src/index"));
    rooms = (await import("../src/game/RoomManager")).RoomManager.getInstance();
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    port = (server.address() as AddressInfo).port;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    sockets.splice(0).forEach((s) => s.disconnect());
  });
  afterAll(() => {
    io.close();
    server.close();
  });

  it("seats five waiting players together and begins once all have arrived", async () => {
    const players = await newPlayers(5);
    for (const p of players.slice(0, 4)) {
      const { body } = await seek(p);
      expect(body).toMatchObject({ success: true, matched: false, status: { inQueue: true } });
    }
    const last = (await seek(players[4])).body;
    expect(last.matched).toBe(true);
    expect(last.roomCode).toMatch(/^[A-Z0-9]{4,10}$/);

    // The others are told the next time they ask
    for (const p of players.slice(0, 4)) expect((await seek(p)).body).toMatchObject({ matched: true, roomCode: last.roomCode });

    const seats = [];
    for (const p of players.slice(0, 4)) seats.push(await arrive(p, last.roomCode));
    await vi.waitFor(() => expect(seats[0].state?.players.filter((p) => p.isConnected)).toHaveLength(4));
    // Nobody plays against an empty chair: not even the host can begin early
    const host = seats.find((_, i) => players[i].id === seats[0].state!.hostId)!;
    host.socket.emit("room:start-game");
    await new Promise((r) => setTimeout(r, 150));
    expect(seats[0].state!.state).toBe("LOBBY");

    seats.push(await arrive(players[4], last.roomCode));
    await vi.waitFor(() => expect(seats.map((s) => s.state?.state)).toEqual(Array(5).fill("CHIT_PICKING")), 4000);
    expect(new Set(seats[0].state!.players.map((p) => p.userId))).toEqual(new Set(players.map((p) => p.id)));
    expect(seats[0].state!.isPractice).toBeFalsy(); // five real players: it counts
  });

  it("frees the seat of a player who never arrives, and keeps the others together", async () => {
    const players = await newPlayers(5);
    let roomCode = "";
    for (const p of players) roomCode = (await seek(p)).body.roomCode;
    const seats = [];
    for (const p of players.slice(0, 4)) seats.push(await arrive(p, roomCode));
    await vi.waitFor(() => expect(seats[0].state?.players).toHaveLength(4), 4000);
    expect(seats[0].state!.state).toBe("LOBBY");
    expect(rooms.getRoomForUser(players[4].id)).toBeUndefined();
    // Now an ordinary open court: others may walk in, and the host may seat bots
    const { body } = await request(app).get("/api/rooms").set("Cookie", players[4].cookie);
    expect(body.rooms.map((r: { roomCode: string }) => r.roomCode)).toContain(roomCode);
  });

  it("still begins when the last player sits down as the wait runs out", async () => {
    const players = await newPlayers(5);
    let roomCode = "";
    for (const p of players) roomCode = (await seek(p)).body.roomCode;
    const waitEnds = Date.now() + 2000;
    const seats = [];
    for (const p of players.slice(0, 4)) seats.push(await arrive(p, roomCode));
    await new Promise((r) => setTimeout(r, waitEnds - Date.now() - 350)); // inside the pause before the start
    seats.push(await arrive(players[4], roomCode));
    await vi.waitFor(() => expect(seats.map((s) => s.state?.state)).toEqual(Array(5).fill("CHIT_PICKING")), 3000);
  }, 10_000);

  it("lets a player decline the seat they were just given", async () => {
    const players = await newPlayers(5);
    let roomCode = "";
    for (const p of players) roomCode = (await seek(p)).body.roomCode;
    const seat = await arrive(players[0], roomCode);
    await cancel(players[4]);
    await vi.waitFor(() => expect(seat.state?.players).toHaveLength(4), 1500);
    expect(rooms.getRoomForUser(players[4].id)).toBeUndefined();
  });

  it("closes the table when nobody arrives at all", async () => {
    const players = await newPlayers(5);
    let roomCode = "";
    for (const p of players) roomCode = (await seek(p)).body.roomCode;
    expect(rooms.getRoom(roomCode)).toBeDefined();
    await vi.waitFor(() => expect(rooms.getRoom(roomCode)).toBeUndefined(), 4000);
  });

  it("never seats someone who closed the page without leaving the queue", async () => {
    const [ghost, ...players] = await newPlayers(6);
    await seek(ghost);
    const real = Date.now;
    vi.spyOn(Date, "now").mockImplementation(() => real() + 60_000);
    for (const p of players.slice(0, 4)) expect((await seek(p)).body.matched).toBe(false);
    const last = (await seek(players[4])).body;
    expect(last.matched).toBe(true);
    expect(rooms.getRoom(last.roomCode)!.players.has(ghost.id)).toBe(false);
  });

  it("asking again keeps one place in the queue", async () => {
    const [a, b] = await newPlayers(2);
    for (let i = 0; i < 6; i++) expect((await seek(a, 6)).body.status).toMatchObject({ position: 1, totalInQueue: 1 });
    expect((await seek(b, 6)).body.status).toMatchObject({ position: 2, totalInQueue: 2 });
    await cancel(a);
    expect((await seek(b, 6)).body.status).toMatchObject({ position: 1, totalInQueue: 1 });
    await cancel(b);
  });

  it("does not queue a player who has a seat elsewhere", async () => {
    const [busy, wanderer, ...players] = await newPlayers(7);
    // In the middle of a match
    const { roomCode } = (await request(app).post("/api/ai-matches").set("Cookie", busy.cookie).send({ mode: "SOLO", maxPlayers: 5 })).body;
    const seat = await arrive(busy, roomCode);
    await vi.waitFor(() => expect(["SHUFFLING", "CHIT_PICKING"]).toContain(seat.state?.state), 3000);
    expect((await seek(busy)).status).toBe(409);

    // Sat down at another table while waiting: the queue lets them go, and their table is left alone
    await seek(wanderer);
    const other = (await request(app).post("/api/rooms").set("Cookie", wanderer.cookie).send({ maxPlayers: 5 })).body.roomCode;
    for (const p of players) await seek(p);
    expect(rooms.getRoomForUser(wanderer.id)?.roomCode).toBe(other);
    expect(rooms.getRoomForUser(players[0].id)?.players.has(wanderer.id)).toBe(false);
  });
});
