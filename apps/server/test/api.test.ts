import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/index";
import { RoomManager } from "../src/game/RoomManager";

describe("Auth and Team API - Integration Tests", () => {
  const uniqueNum = Math.floor(Math.random() * 89999 + 10000);
  const testUser = {
    username: `user_${uniqueNum}`,
    email: `test_${uniqueNum}@rajaranionline.com`,
    password: "Password123!",
    confirmPassword: "Password123!",
  };

  let sessionCookie: string;
  const cookieOf = (res: request.Response) => (res.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("session_token="))!;

  it("POST /api/auth/register should create new user with unique playerCode", async () => {
    const res = await request(app).post("/api/auth/register").send(testUser);
    if (res.status !== 201) {
      console.log("Register failed with status", res.status, res.body);
    }

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.playerCode).toMatch(/^RR[A-Z0-9]{5}$/);
    expect(res.body.token).toBeUndefined();
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    sessionCookie = cookie.split(";")[0];
  });

  it("POST /api/auth/register should reject duplicate email", async () => {
    const res = await request(app).post("/api/auth/register").send(testUser);

    expect(res.status).toBe(409);
    expect(res.body.error).toContain("already registered");
  });

  it("POST /api/auth/login should authenticate user with valid credentials", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: testUser.email,
      password: testUser.password,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeUndefined();
    expect(cookieOf(res)).toMatch(/HttpOnly/);
  });

  it("GET /api/players/me should return player profile with playerCode", async () => {
    const res = await request(app)
      .get("/api/players/me")
      .set("Cookie", sessionCookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.player.username).toBe(testUser.username);
  });

  it("POST /api/teams should create team and assign user as OWNER", async () => {
    const res = await request(app)
      .post("/api/teams")
      .set("Cookie", sessionCookie)
      .send({
        name: `Team Chola ${uniqueNum}`,
        description: "Royal paper chit team",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.team.inviteCode).toMatch(/^TM[A-Z0-9]{4}$/);
  });

  it("POST /api/auth/forgot-password answers the same for known and unknown emails", async () => {
    const known = await request(app).post("/api/auth/forgot-password").send({ email: testUser.email });
    const unknown = await request(app).post("/api/auth/forgot-password").send({ email: `nobody_${uniqueNum}@rajaranionline.com` });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body.message).toBe(unknown.body.message);
    expect(known.body.devToken).toBeDefined(); // tests and local development only
    expect(unknown.body.devToken).toBeUndefined();
  });

  it("never hands out a reset token in production", async () => {
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const res = await request(app).post("/api/auth/forgot-password").send({ email: testUser.email });
      expect(res.status).toBe(503);
      expect(res.body.devToken).toBeUndefined();
    } finally {
      process.env.NODE_ENV = before;
    }
  });

  it("marks the session cookie Secure in production", async () => {
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const res = await request(app).post("/api/auth/login").send({ email: testUser.email, password: testUser.password });
      expect(cookieOf(res)).toMatch(/Secure/);
    } finally {
      process.env.NODE_ENV = before;
    }
  });

  it("API answers are never cached", async () => {
    const res = await request(app).get("/api/auth/me").set("Cookie", sessionCookie);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("GET /api/rooms points a player back to the match they left", async () => {
    const rooms = () => request(app).get("/api/rooms").set("Cookie", sessionCookie);
    expect((await rooms()).body.activeRoomCode).toBeNull();

    const made = await request(app).post("/api/ai-matches").set("Cookie", sessionCookie).send({ mode: "SOLO", maxPlayers: 5 });
    expect(made.status).toBe(201);
    expect((await rooms()).body.activeRoomCode).toBeNull(); // still a waiting room

    const room = RoomManager.getInstance().getRoom(made.body.roomCode)!;
    room.state = "GUESSING_PHASE";
    expect((await rooms()).body.activeRoomCode).toBe(made.body.roomCode);
    room.state = "MATCH_FINISHED";
    expect((await rooms()).body.activeRoomCode).toBeNull();
  });

  it("POST /api/auth/logout ends the session", async () => {
    const out = await request(app).post("/api/auth/logout").set("Cookie", sessionCookie);
    expect(cookieOf(out)).toMatch(/Expires=Thu, 01 Jan 1970/);
    const res = await request(app).get("/api/auth/me").set("Cookie", sessionCookie);
    expect(res.status).toBe(401);
  });
});
