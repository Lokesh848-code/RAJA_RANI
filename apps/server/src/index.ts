import express, { NextFunction, Request, Response } from "express";
import http from "http";
import { Server as SocketIOServer } from "socket.io";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import path from "path";

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config(); // fallback

import authRouter from "./routes/auth";
import playersRouter from "./routes/players";
import teamsRouter from "./routes/teams";
import gamesRouter from "./routes/games";
import { setupSocketGateway } from "./socket/gateway";
import { prisma } from "./db";
import { RoomManager } from "./game/RoomManager";

const isProd = process.env.NODE_ENV === "production";
const isTest = process.env.NODE_ENV === "test";
const PORT = Number(process.env.PORT) || 4000;

// Comma-separated list of allowed browser origins in production
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

if (isProd) {
  const missing = ["DATABASE_URL", "CLIENT_URL"].filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`[Raja Rani Server] Missing required environment variables: ${missing.join(", ")}`);
    process.exit(1);
  }
}

const corsOrigin = isProd ? allowedOrigins : true;

const app = express();
const server = http.createServer(app);

// How many proxies stand in front of this server, so rate limits see the player's
// own address: "false" for none, or a number (behind Vercel and a host's own proxy, 2).
const trustProxy = process.env.TRUST_PROXY ?? "1";
if (trustProxy !== "false") app.set("trust proxy", Number(trustProxy) || 1);
app.disable("x-powered-by");

app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({ limit: "100kb", inflate: false }));
app.use(cookieParser());

// Answers are personal: no browser or CDN may keep them
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// Rate limits (skipped in tests). Guesses are also counted per account, so an
// attacker cannot get round the limit by changing address.
const accountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: false,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  skip: (req) => isTest || typeof req.body?.email !== "string",
  keyGenerator: (req) => req.body.email.toLowerCase().trim().slice(0, 254),
  message: { error: "Too many attempts for this account, please try again later." },
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: { error: "Too many attempts, please try again later." },
});
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => isTest,
  message: { error: "Too many requests, please slow down." },
});

app.use("/api", apiLimiter);
app.use(["/api/auth/login", "/api/auth/register", "/api/auth/forgot-password", "/api/auth/reset-password"], authLimiter);
app.use("/api/auth/login", accountLimiter);

// REST API Routes
app.use("/api/auth", authRouter);
app.use("/api/players", playersRouter);
app.use("/api/teams", teamsRouter);
app.use("/api", gamesRouter);

// For the host's frequent checks: leaves the database alone, so that it can sleep when nobody plays
app.get("/api/health/live", (_req, res) => {
  res.json({ status: "running" });
});

// Health check (also verifies the database)
app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: "healthy",
      uptime: Math.round(process.uptime()),
      activeRooms: RoomManager.getInstance().getRoomCount(),
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({ status: "unhealthy", timestamp: new Date().toISOString() });
  }
});

// Unknown API routes
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Central error handler: never leak stack traces in production
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON body" });
  }
  console.error("[Raja Rani Server] Unhandled error:", err);
  res.status(err?.status || 500).json({ error: isProd ? "Internal server error" : err?.message || "Internal server error" });
});

// Setup Socket.IO Gateway
const io = new SocketIOServer(server, {
  cors: { origin: corsOrigin, credentials: true },
  pingTimeout: 30000,
  pingInterval: 10000,
  maxHttpBufferSize: 1e5,
});

const gateway = setupSocketGateway(io);

if (!isTest) {
  server.listen(PORT, () => {
    console.log(`[Raja Rani Server] Running on port ${PORT} (${isProd ? "production" : "development"})`);
    // Rooms live in memory, so any still open in the database ended with the last run
    prisma.gameRoom
      .updateMany({ where: { status: { in: ["LOBBY", "PLAYING"] } }, data: { status: "ABANDONED" } })
      .catch((err) => console.error("[Raja Rani Server] Could not close old rooms:", err));
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Raja Rani Server] ${signal} received, shutting down...`);
    gateway.shutdown();
    io.close();
    server.close(async () => {
      await prisma.$disconnect().catch(() => undefined);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (reason) => {
    console.error("[Raja Rani Server] Unhandled promise rejection:", reason);
  });
}

export { app, server, io };
