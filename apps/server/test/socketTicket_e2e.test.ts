import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "http";
import { AddressInfo } from "net";
import request from "supertest";
import { Server } from "socket.io";
import { io as ioc, Socket } from "socket.io-client";
import { app } from "../src/index";
import { prisma } from "../src/db";
import { setupSocketGateway } from "../src/socket/gateway";
import { generatePlayerCode, generateSessionToken } from "../src/utils/crypto";

describe("Realtime connection tickets", () => {
  const server = http.createServer();
  const io = new Server(server);
  let gateway: ReturnType<typeof setupSocketGateway>;
  let port: number;
  let userId: string;
  let cookie: string;

  beforeAll(async () => {
    gateway = setupSocketGateway(io);
    await new Promise<void>((r) => server.listen(0, r));
    port = (server.address() as AddressInfo).port;
    const n = Math.floor(Math.random() * 1e9);
    const user = await prisma.user.create({
      data: { username: `tkt_${n}`, email: `tkt_${n}@test.local`, passwordHash: "x", playerCode: generatePlayerCode() },
    });
    userId = user.id;
    const token = generateSessionToken();
    await prisma.session.create({ data: { userId, token, expiresAt: new Date(Date.now() + 864e5) } });
    cookie = `session_token=${token}`;
  });

  afterAll(async () => {
    gateway.shutdown();
    io.close();
    await prisma.user.delete({ where: { id: userId } });
  });

  const connect = (auth: object) =>
    new Promise<{ ok: boolean; socket: Socket }>((resolve) => {
      const socket = ioc(`http://localhost:${port}`, { auth, transports: ["websocket"], reconnection: false, forceNew: true });
      socket.on("connect", () => resolve({ ok: true, socket }));
      socket.on("connect_error", () => resolve({ ok: false, socket }));
    });

  it("needs a session to get a ticket", async () => {
    expect((await request(app).post("/api/auth/socket-ticket")).status).toBe(401);
  });

  it("opens one connection per ticket", async () => {
    const res = await request(app).post("/api/auth/socket-ticket").set("Cookie", cookie);
    expect(res.status).toBe(200);
    const first = await connect({ ticket: res.body.ticket });
    expect(first.ok).toBe(true);
    const second = await connect({ ticket: res.body.ticket });
    expect(second.ok).toBe(false);
    first.socket.close();
  });

  it("refuses a missing or made-up ticket", async () => {
    expect((await connect({})).ok).toBe(false);
    expect((await connect({ ticket: "a".repeat(64) })).ok).toBe(false);
  });
});
