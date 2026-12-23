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

describe("The tutorial", () => {
  it("is remembered on the account, so it opens by itself only once on any device", async () => {
    const username = `tut_${Math.random().toString(36).slice(2, 8)}`;
    const account = { email: `${username}@rajaranionline.com`, password: "Password123!" };
    const cookie = (res: request.Response) =>
      (res.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("session_token="))!.split(";")[0];
    const seen = async (c: string) => (await request(app).get("/api/auth/me").set("Cookie", c)).body.user.tutorialSeen;

    const phone = cookie(await request(app).post("/api/auth/register").send({ ...account, username, confirmPassword: account.password }));
    expect(await seen(phone)).toBe(false);

    const patch = (body: object) => request(app).patch("/api/players/me").set("Cookie", phone).send(body);
    expect((await patch({ tutorialSeen: true })).status).toBe(200);
    expect(await seen(phone)).toBe(true);
    expect(await seen(cookie(await request(app).post("/api/auth/login").send(account)))).toBe(true);

    // It stays seen, whatever else changes
    expect((await patch({ tutorialSeen: false })).status).toBe(400);
    expect((await patch({ avatar: "rani_2" })).body.player.tutorialSeen).toBe(true);
  });
});

describe("Changing a username", () => {
  const run = Math.random().toString(36).slice(2, 7);
  const signUp = async (username: string) => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ username, email: `${username}@rajaranionline.com`, password: "Password123!", confirmPassword: "Password123!" });
    expect(res.status).toBe(201);
    return (res.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("session_token="))!.split(";")[0];
  };
  const rename = (cookie: string, username: unknown) => request(app).patch("/api/players/me").set("Cookie", cookie).send({ username });

  it("saves a free name, and refuses taken or unusable ones", async () => {
    const mine = await signUp(`ann_${run}`);
    const other = await signUp(`ben_${run}`);

    const ok = await rename(mine, `cat_${run}`);
    expect(ok.status).toBe(200);
    expect(ok.body.player.username).toBe(`cat_${run}`);
    const me = await request(app).get("/api/auth/me").set("Cookie", mine);
    expect(me.body.user.username).toBe(`cat_${run}`);

    // Taken, also when only the capitals differ
    for (const name of [`ben_${run}`, `BEN_${run.toUpperCase()}`]) {
      const res = await rename(mine, name);
      expect(res.status).toBe(409);
      expect(res.body.error).toBe("Username is already taken");
    }
    // Changing the capitals of one's own name is fine, and "_" is a letter like any other
    expect((await rename(mine, `CAT_${run}`)).status).toBe(200);
    await signUp(`dogX${run}`);
    expect((await rename(mine, `dog_${run}`)).status).toBe(200);
    // The name given up is free for somebody else
    expect((await rename(other, `ann_${run}`)).status).toBe(200);

    for (const [name, reason] of [["ab", /at least 3/], ["a".repeat(21), /at most 20/], ["two words", /letters, numbers/], ["राजा_123", /letters, numbers/]] as const) {
      const res = await rename(mine, name);
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(reason);
    }
    expect((await request(app).patch("/api/players/me").send({ username: `eve_${run}` })).status).toBe(401);
  });

  it("gives a free name to only one of two players who ask at once", async () => {
    const cookies = await Promise.all([signUp(`fay_${run}`), signUp(`gus_${run}`)]);
    const answers = await Promise.all(cookies.map((c) => rename(c, `hot_${run}`)));
    expect(answers.map((a) => a.status).sort()).toEqual([200, 409]);
  });

  it("shows the new name when the player returns to their table", async () => {
    const cookie = await signUp(`ivy_${run}`);
    const { roomCode } = (await request(app).post("/api/rooms").set("Cookie", cookie).send({ maxPlayers: 5 })).body;
    await rename(cookie, `joy_${run}`);
    await request(app).post(`/api/rooms/${roomCode}/join`).set("Cookie", cookie).send({});
    const names = Array.from(RoomManager.getInstance().getRoom(roomCode)!.players.values()).map((p) => p.username);
    expect(names).toEqual([`joy_${run}`]);
  });
});
