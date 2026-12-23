import { Server as SocketIOServer, Socket } from "socket.io";
import { prisma } from "../db";
import { MatchmakingQueue } from "../game/MatchmakingQueue";
import { RoomManager } from "../game/RoomManager";
import { GameEngine, ActiveRoomState, isPureBot } from "../game/GameEngine";
import {
  ClientToServerEvents,
  ServerToClientEvents,
  GAME_TIMINGS,
  BotDifficultySchema,
  BotSeatSchema,
} from "@raja-rani/shared";
import { BotOrchestrator } from "../bots/orchestrator";
import { readTell } from "../bots/strategies";
import { SESSION_COOKIE, redeemSocketTicket } from "../utils/session";

interface AuthenticatedSocket extends Socket<ClientToServerEvents, ServerToClientEvents> {
  user?: {
    id: string;
    username: string;
    playerCode: string;
    avatar: string;
  };
}

export interface GatewayOptions {
  /** Length of the kulukkal (bowl shuffle) phase before each round. */
  kulukkalMs?: number;
  /** How long round results stay on screen before the next kulukkal. */
  roundReviewMs?: number;
  /** Time a player has to act on their turn before the server acts for them. */
  turnMs?: number;
  /** How long a matchmade table waits for everybody to arrive. */
  gatherMs?: number;
  /** How long a lobby seat is held for a disconnected player. */
  lobbyGraceMs?: number;
  /** How long a room survives with nobody connected. */
  idleRoomMs?: number;
  /** How long a disconnected player's seat waits before a stand-in bot takes it (when enabled). */
  standInGraceMs?: number;
  /** Multiplies bot thinking delays (tests use a tiny value). */
  botPaceScale?: number;
  /** Random source for bot decisions (tests inject a seeded one). */
  botRng?: () => number;
}

const envMs = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
};

const ROOM_CODE_RE = /^[A-Z0-9]{4,10}$/;

export function setupSocketGateway(
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>,
  options: GatewayOptions = {}
) {
  const roomManager = RoomManager.getInstance();
  const timings = {
    kulukkalMs: options.kulukkalMs ?? envMs("KULUKKAL_MS", GAME_TIMINGS.kulukkalMs),
    roundReviewMs: options.roundReviewMs ?? envMs("ROUND_REVIEW_MS", GAME_TIMINGS.roundReviewMs),
    turnMs: options.turnMs ?? envMs("TURN_MS", GAME_TIMINGS.turnMs),
    gatherMs: options.gatherMs ?? envMs("GATHER_MS", GAME_TIMINGS.gatherMs),
    lobbyGraceMs: options.lobbyGraceMs ?? envMs("LOBBY_GRACE_MS", 15000),
    idleRoomMs: options.idleRoomMs ?? envMs("IDLE_ROOM_MS", 10 * 60 * 1000),
    standInGraceMs: options.standInGraceMs ?? envMs("STAND_IN_GRACE_MS", 30000),
  };

  // ---------------------------------------------------------------------------
  // Per-room timers. Every phase transition goes through these so a stale
  // timer can never fire into a newer phase.
  // ---------------------------------------------------------------------------
  const phaseTimers = new Map<string, NodeJS.Timeout>();
  const idleTimers = new Map<string, NodeJS.Timeout>();
  const lobbyGraceTimers = new Map<string, NodeJS.Timeout>(); // userId -> timer
  const standInTimers = new Map<string, NodeJS.Timeout>(); // userId -> timer

  // AI bots play their seats through the same game functions humans use
  const bots = new BotOrchestrator(
    {
      revealRoyal: (room, botId) => revealRoyal(room, botId, false),
      makeGuess: (room, botId, suspectId) => applyGuess(room, botId, suspectId, false),
      say: (room, bot, text) =>
        io.to(room.roomCode).emit("room:chat", {
          userId: bot.userId,
          username: bot.username,
          message: text,
          timestamp: new Date().toISOString(),
        }),
      broadcast: (roomCode) => broadcastRoomUpdate(roomCode),
    },
    options.botRng,
    options.botPaceScale ?? 1
  );

  const clearPhaseTimer = (roomCode: string) => {
    const t = phaseTimers.get(roomCode);
    if (t) clearTimeout(t);
    phaseTimers.delete(roomCode);
  };

  const setPhaseTimer = (roomCode: string, ms: number, fn: () => void) => {
    clearPhaseTimer(roomCode);
    phaseTimers.set(
      roomCode,
      setTimeout(() => {
        phaseTimers.delete(roomCode);
        try {
          fn();
        } catch (err) {
          console.error(`[Gateway] Phase timer failed for ${roomCode}:`, err);
        }
      }, ms)
    );
  };

  const clearRoomTimers = (roomCode: string) => {
    clearPhaseTimer(roomCode);
    bots.clear(roomCode);
    const idle = idleTimers.get(roomCode);
    if (idle) clearTimeout(idle);
    idleTimers.delete(roomCode);
  };

  // Send state to room and private chits to each player
  const broadcastRoomUpdate = (roomCode: string) => {
    const room = roomManager.getRoom(roomCode);
    if (!room) return;

    io.to(roomCode).emit("room:state", GameEngine.getPublicRoomView(room));

    for (const player of room.players.values()) {
      if (player.socketId && player.assignedRole && !player.isBot) {
        const chit = GameEngine.getPrivateChit(player);
        if (chit) io.to(player.socketId).emit("game:chit-assigned", chit);
      }
    }

    bots.schedule(room);
  };

  // ---------------------------------------------------------------------------
  // Game flow: KULUKKAL -> CHIT_PICKING (Raja reveals) -> GUESSING_PHASE (chain hunt, Raja -> ... -> Chor)
  //            -> ROUND_RESULTS -> KULUKKAL ...
  // ---------------------------------------------------------------------------
  const startKulukkal = (room: ActiveRoomState) => {
    bots.clear(room.roomCode);
    const ms = room.kulukkalMs ?? timings.kulukkalMs;
    GameEngine.beginKulukkal(room, ms);
    broadcastRoomUpdate(room.roomCode);
    setPhaseTimer(room.roomCode, ms, () => dealChits(room));
  };

  /** Seats are all filled and ready: the match begins. */
  const startMatch = (room: ActiveRoomState) => {
    room.autoStart = false;
    room.gathering = false;
    room.currentRound = 1;
    room.winnerPlayerId = undefined;
    room.publicHistory = [];
    room.isPractice = Array.from(room.players.values()).some((p) => p.isBot);
    for (const p of room.players.values()) p.score = 0;

    startKulukkal(room);

    prisma.gameRoom
      .update({ where: { roomCode: room.roomCode }, data: { status: "PLAYING" } })
      .catch((err) => console.error("[Gateway] Failed to mark room playing:", err));
  };

  const canStart = (room: ActiveRoomState) =>
    room.state === "LOBBY" &&
    room.players.size >= room.maxPlayers &&
    Array.from(room.players.values()).every((p) => p.isHost || p.isReady);

  /** Whether a match that begins by itself can do so now. */
  const canAutoStart = (room: ActiveRoomState) =>
    !!room.autoStart &&
    canStart(room) &&
    (room.gathering
      ? Array.from(room.players.values()).every((p) => p.isConnected)
      : !!room.players.get(room.hostId)?.isConnected);

  // A stand-in bot takes a disconnected player's seat after the grace period
  const scheduleStandIn = (room: ActiveRoomState, userId: string) => {
    if (!room.autoStandIn) return;
    const existing = standInTimers.get(userId);
    if (existing) clearTimeout(existing);
    standInTimers.set(
      userId,
      setTimeout(() => {
        standInTimers.delete(userId);
        const current = roomManager.getRoom(room.roomCode);
        const seat = current?.players.get(userId);
        if (!current || !seat || seat.isConnected || seat.isBot) return;
        if (current.state === "LOBBY" || current.state === "MATCH_FINISHED") return;
        roomManager.makeStandIn(current, userId);
        current.lastAnnouncement = `🤖 A stand-in bot takes ${seat.username}'s seat until they return.`;
        broadcastRoomUpdate(current.roomCode);
      }, timings.standInGraceMs)
    );
  };

  const cancelStandIn = (userId: string) => {
    const t = standInTimers.get(userId);
    if (t) clearTimeout(t);
    standInTimers.delete(userId);
  };

  const dealChits = (room: ActiveRoomState) => {
    if (room.state !== "SHUFFLING") return;
    GameEngine.startRound(room);
    startTurnTimer(room);
    broadcastRoomUpdate(room.roomCode);
  };

  // Starts (or restarts) the turn clock for whoever must act now
  const startTurnTimer = (room: ActiveRoomState) => {
    if (timings.turnMs <= 0) {
      room.turnEndsAt = undefined;
      return;
    }
    room.turnDurationMs = timings.turnMs;
    room.turnEndsAt = Date.now() + timings.turnMs;
    setPhaseTimer(room.roomCode, timings.turnMs, () => onTurnTimeout(room));
  };

  const onTurnTimeout = (room: ActiveRoomState) => {
    if (room.state === "CHIT_PICKING" && room.currentGuesserId) {
      revealRoyal(room, room.currentGuesserId, true);
      return;
    }
    if (room.state === "GUESSING_PHASE" && room.currentGuesserId) {
      // The court picks for the seeker, skipping players already known not to hold the chit
      const all = GameEngine.getEligibleSuspects(room, room.currentGuesserId);
      const fresh = all.filter((p) => !room.clearedUserIds?.has(p.userId));
      const candidates = fresh.length ? fresh : all;
      if (candidates.length === 0) return;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      applyGuess(room, room.currentGuesserId, pick.userId, true).catch((err) =>
        console.error(`[Gateway] Auto-guess failed in ${room.roomCode}:`, err)
      );
    }
  };

  // The Raja reveals; then he must find the Rani
  const revealRoyal = (room: ActiveRoomState, userId: string, auto: boolean) => {
    GameEngine.revealRoyal(room, userId, auto);
    startTurnTimer(room);
    broadcastRoomUpdate(room.roomCode);
  };

  const applyGuess = async (room: ActiveRoomState, guesserId: string, suspectUserId: string, auto: boolean) => {
    const result = GameEngine.makeGuess(room, guesserId, suspectUserId, auto);

    if (result.outcome !== "ROUND_OVER" || !result.roundResult) {
      // The hunt goes on: a new seeker (found or swapped in) gets a fresh turn clock
      startTurnTimer(room);
      broadcastRoomUpdate(room.roomCode);
      logAction(room, guesserId, suspectUserId, result, auto);
      return;
    }

    io.to(room.roomCode).emit("game:round-ended", result.roundResult);

    room.turnEndsAt = undefined;
    if (result.isMatchFinished) {
      clearPhaseTimer(room.roomCode);
    } else {
      // Review the results, then shake the bowl again for the next round
      setPhaseTimer(room.roomCode, timings.roundReviewMs, () => {
        if (room.state !== "ROUND_RESULTS") return;
        room.currentRound += 1;
        startKulukkal(room);
      });
    }

    broadcastRoomUpdate(room.roomCode);

    if (result.isMatchFinished) {
      io.to(room.roomCode).emit("game:match-finished", {
        winnerId: room.winnerPlayerId || "",
        finalScores: result.roundResult!.scores,
      });
      await finalizeMatch(room);
    }

    // Audit log is written after players already see the update
    logAction(room, guesserId, suspectUserId, result, auto);
  };

  const logAction = (
    room: ActiveRoomState,
    guesserId: string,
    suspectUserId: string,
    result: { isCorrect: boolean; announcement: string },
    auto: boolean
  ) => {
    prisma.gameRoom
      .findUnique({ where: { roomCode: room.roomCode } })
      .then((dbRoom) => {
        if (!dbRoom) return;
        return prisma.gameAction.create({
          data: {
            gameRoomId: dbRoom.id,
            playerId: guesserId,
            actionType: result.isCorrect ? "CORRECT_GUESS" : "WRONG_GUESS",
            payload: JSON.stringify({
              guesserUserId: guesserId,
              suspectUserId,
              isCorrect: result.isCorrect,
              auto,
              announcement: result.announcement,
            }),
            round: room.currentRound,
          },
        });
      })
      .catch((err) => console.error("[Gateway] Failed to log action:", err));
  };

  const scheduleIdleCleanup = (room: ActiveRoomState) => {
    const anyoneConnected = Array.from(room.players.values()).some((p) => p.isConnected && !p.isBot);
    const existing = idleTimers.get(room.roomCode);
    if (anyoneConnected) {
      if (existing) clearTimeout(existing);
      idleTimers.delete(room.roomCode);
      return;
    }
    if (existing) return;
    idleTimers.set(
      room.roomCode,
      setTimeout(() => {
        idleTimers.delete(room.roomCode);
        const current = roomManager.getRoom(room.roomCode);
        if (!current || Array.from(current.players.values()).some((p) => p.isConnected && !p.isBot)) return;
        clearRoomTimers(room.roomCode);
        roomManager.deleteRoom(room.roomCode);
        prisma.gameRoom
          .updateMany({ where: { roomCode: room.roomCode, status: { not: "FINISHED" } }, data: { status: "ABANDONED" } })
          .catch((err) => console.error("[Gateway] Failed to mark room abandoned:", err));
        console.log(`[Gateway] Room ${room.roomCode} closed after being idle`);
      }, timings.idleRoomMs)
    );
  };

  const removeFromLobby = (userId: string) => {
    const room = roomManager.getRoomForUser(userId);
    if (!room || room.state !== "LOBBY") return;
    const res = roomManager.leaveRoom(userId);
    if (!res) return;
    if (res.roomDeleted) {
      clearRoomTimers(res.roomCode);
      prisma.gameRoom
        .updateMany({ where: { roomCode: res.roomCode, status: "LOBBY" }, data: { status: "ABANDONED" } })
        .catch((err) => console.error("[Gateway] Failed to close empty room:", err));
    } else {
      broadcastRoomUpdate(res.roomCode);
    }
  };

  // ---------------------------------------------------------------------------
  // Matchmaking: the seats are given out first, then the players arrive
  // ---------------------------------------------------------------------------
  const stopWaiting = (room: ActiveRoomState) => {
    if (!room.gathering || room.state !== "LOBBY") return;
    if (canAutoStart(room)) return startMatch(room); // the last one has only just sat down
    // From here it is an ordinary open court, with a host who decides
    room.gathering = false;
    room.autoStart = false;
    const absent = Array.from(room.players.values()).filter((p) => !p.isConnected && !p.isBot);
    if (absent.length > 0 && absent.length < room.players.size) {
      room.lastAnnouncement =
        absent.length === 1 ? `${absent[0].username} did not arrive.` : `${absent.length} players did not arrive.`;
    }
    for (const p of absent) {
      if (roomManager.getRoomForUser(p.userId) === room) removeFromLobby(p.userId);
      else room.players.delete(p.userId);
    }
    broadcastRoomUpdate(room.roomCode);
  };

  MatchmakingQueue.getInstance().attach({
    onTable: (room) => setPhaseTimer(room.roomCode, timings.gatherMs, () => stopWaiting(room)),
    onDecline: removeFromLobby,
  });

  // ---------------------------------------------------------------------------
  // Authentication
  // ---------------------------------------------------------------------------
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const select = { id: true, username: true, playerCode: true, avatar: true };

      // Browsers bring a one-time ticket from POST /api/auth/socket-ticket
      const ticketUserId = redeemSocketTicket(socket.handshake.auth?.ticket);
      if (ticketUserId) {
        const player = await prisma.user.findUnique({ where: { id: ticketUserId }, select });
        if (!player) return next(new Error("Player not found"));
        socket.user = player;
        return next();
      }

      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace("Bearer ", "") ||
        parseCookie(socket.handshake.headers.cookie || "")[SESSION_COOKIE];

      if (!token || typeof token !== "string") {
        return next(new Error("Authentication token required"));
      }

      const session = await prisma.session.findUnique({
        where: { token },
        include: {
          user: { select },
        },
      });

      if (!session || session.expiresAt < new Date()) {
        return next(new Error("Session expired or invalid"));
      }

      socket.user = session.user;
      next();
    } catch (err) {
      console.error("Socket auth error:", err);
      next(new Error("Socket authentication failed"));
    }
  });

  io.on("connection", (socket: AuthenticatedSocket) => {
    const user = socket.user!;

    // Simple per-socket flood guard
    let windowStart = Date.now();
    let eventCount = 0;
    const allow = () => {
      const now = Date.now();
      if (now - windowStart > 5000) {
        windowStart = now;
        eventCount = 0;
      }
      eventCount += 1;
      return eventCount <= 40;
    };

    // Wraps a handler so bad input or a thrown error can never crash the process
    const on = <E extends keyof ClientToServerEvents>(event: E, handler: (...args: any[]) => unknown) => {
      socket.on(event, (async (...args: any[]) => {
        if (!allow()) {
          socket.emit("error:message", { code: "RATE_LIMITED", message: "Slow down, noble one!" });
          return;
        }
        try {
          await handler(...args);
        } catch (err: any) {
          socket.emit("error:message", { code: "ACTION_FAILED", message: err?.message || "Action failed" });
        }
      }) as any);
    };

    on("room:join", async (roomCode: unknown) => {
      if (typeof roomCode !== "string") throw new Error("Invalid room code");
      const code = roomCode.trim().toUpperCase();
      if (!ROOM_CODE_RE.test(code)) throw new Error("Invalid room code");

      // Leaving a different room first keeps the user mapped to one room
      const previous = roomManager.getRoomForUser(user.id);
      if (previous && previous.roomCode !== code) {
        socket.leave(previous.roomCode);
        if (previous.state === "LOBBY") removeFromLobby(user.id);
        else roomManager.detachUser(user.id);
      }

      // The portrait may have been changed on the profile since this socket connected
      const fresh = await prisma.user.findUnique({ where: { id: user.id }, select: { avatar: true } });
      if (fresh) user.avatar = fresh.avatar;

      let room: ActiveRoomState;
      try {
        room = await roomManager.joinRoom(code, user);
      } catch (err: any) {
        socket.emit("error:message", { code: "JOIN_FAILED", message: err.message || "Failed to join room" });
        return;
      }

      const grace = lobbyGraceTimers.get(user.id);
      if (grace) clearTimeout(grace);
      lobbyGraceTimers.delete(user.id);
      cancelStandIn(user.id);

      const player = room.players.get(user.id);
      if (player) {
        player.socketId = socket.id;
        player.isConnected = true;
      }

      socket.join(code);
      scheduleIdleCleanup(room);
      broadcastRoomUpdate(code);

      // A moment to see the table before the bowl is shaken
      if (canAutoStart(room)) {
        setTimeout(() => {
          if (canAutoStart(room)) startMatch(room);
        }, 700);
      }
    });

    on("room:leave", () => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room) return;
      socket.leave(room.roomCode);
      if (room.state === "LOBBY") {
        removeFromLobby(user.id);
      } else {
        // Mid-match: the seat stays, the turn timer plays for them
        const player = room.players.get(user.id);
        if (player) {
          player.isConnected = false;
          player.socketId = undefined;
        }
        roomManager.detachUser(user.id);
        scheduleIdleCleanup(room);
        scheduleStandIn(room, user.id);
        broadcastRoomUpdate(room.roomCode);
      }
      socket.emit("room:left");
    });

    on("room:toggle-ready", () => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room || room.state !== "LOBBY") return;
      const player = room.players.get(user.id);
      if (player && !player.isHost) {
        player.isReady = !player.isReady;
        broadcastRoomUpdate(room.roomCode);
      }
    });

    on("room:start-game", async () => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room) throw new Error("You are not in a room");
      if (room.state !== "LOBBY") throw new Error("The match has already started");
      if (room.hostId !== user.id) throw new Error("Only the host can start the game");
      if (room.gathering) throw new Error("Your rivals are still on their way");
      if (room.players.size < room.maxPlayers) {
        throw new Error(`Need ${room.maxPlayers} players to start. Current: ${room.players.size}`);
      }
      for (const p of room.players.values()) {
        if (!p.isHost && !p.isReady) throw new Error("All players must be ready before starting");
      }
      startMatch(room);
    });

    // ---- Host-only bot seat controls ------------------------------------------
    const hostLobby = () => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room) throw new Error("You are not in a room");
      if (room.hostId !== user.id) throw new Error("Only the host can seat or dismiss bots");
      if (room.state !== "LOBBY") throw new Error("Bots can only be changed before the match begins");
      return room;
    };

    on("room:add-bot", (seat: unknown) => {
      const room = hostLobby();
      const parsed = BotSeatSchema.safeParse(seat ?? {});
      if (!parsed.success) throw new Error("Invalid bot settings");
      roomManager.addBot(room, parsed.data);
      broadcastRoomUpdate(room.roomCode);
    });

    on("room:remove-bot", (botId: unknown) => {
      const room = hostLobby();
      if (botId !== undefined && (typeof botId !== "string" || botId.length > 64)) throw new Error("Invalid bot");
      roomManager.removeBot(room, botId as string | undefined);
      broadcastRoomUpdate(room.roomCode);
    });

    on("room:fill-bots", (difficulty: unknown) => {
      const room = hostLobby();
      const parsed = BotDifficultySchema.safeParse(difficulty ?? "MEDIUM");
      if (!parsed.success) throw new Error("Unknown difficulty");
      if (roomManager.fillWithBots(room, parsed.data) === 0) throw new Error("Every throne is already taken");
      broadcastRoomUpdate(room.roomCode);
    });

    on("room:set-bot-difficulty", (botId: unknown, difficulty: unknown) => {
      const room = hostLobby();
      const parsed = BotDifficultySchema.safeParse(difficulty);
      if (typeof botId !== "string" || !parsed.success) throw new Error("Invalid bot settings");
      roomManager.setBotDifficulty(room, botId, parsed.data);
      broadcastRoomUpdate(room.roomCode);
    });

    on("room:set-auto-stand-in", (enabled: unknown) => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room || room.hostId !== user.id) throw new Error("Only the host can change this");
      room.autoStandIn = enabled === true;
      broadcastRoomUpdate(room.roomCode);
    });

    on("room:replace-with-bot", (targetId: unknown) => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room || room.hostId !== user.id) throw new Error("Only the host can call in a stand-in");
      if (room.state === "LOBBY" || room.state === "MATCH_FINISHED") throw new Error("Stand-ins only play during a match");
      if (typeof targetId !== "string" || targetId.length > 64) throw new Error("Invalid player");
      const seat = roomManager.makeStandIn(room, targetId);
      cancelStandIn(targetId);
      room.lastAnnouncement = `🤖 A stand-in bot takes ${seat.username}'s seat until they return.`;
      broadcastRoomUpdate(room.roomCode);
    });

    on("game:reveal-royal", () => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room || room.state !== "CHIT_PICKING") return;
      if (room.currentGuesserId !== user.id) throw new Error("It is not your turn to reveal!");
      revealRoyal(room, user.id, false);
    });

    const handleMakeGuess = async (suspectUserId: unknown) => {
      if (typeof suspectUserId !== "string" || suspectUserId.length > 64) throw new Error("Invalid player");
      const room = roomManager.getRoomForUser(user.id);
      if (!room || room.state !== "GUESSING_PHASE") return;
      if (room.currentGuesserId !== user.id) throw new Error("It is not your turn to guess!");
      if (suspectUserId === user.id) throw new Error("You cannot suspect yourself");
      if (!room.players.has(suspectUserId)) throw new Error("That player is not in this court");
      if (room.confirmedRoleUsers?.has(suspectUserId)) throw new Error("That player's identity is already confirmed!");
      await applyGuess(room, user.id, suspectUserId, false);
    };

    on("game:make-guess", handleMakeGuess);

    // Chat: at most 5 messages per 5 seconds per socket
    const chatTimes: number[] = [];
    on("room:send-chat", (message: unknown) => {
      if (typeof message !== "string") return;
      const text = message.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 150);
      if (!text) return;
      const room = roomManager.getRoomForUser(user.id);
      if (!room) return;

      const now = Date.now();
      while (chatTimes.length && now - chatTimes[0] > 5000) chatTimes.shift();
      if (chatTimes.length >= 5) throw new Error("You are whispering too fast");
      chatTimes.push(now);

      // Table talk while chits are hidden is public, and bots may read it like anyone else
      if (room.state === "CHIT_PICKING" || room.state === "GUESSING_PHASE") {
        room.roundTells ??= {};
        const prev = room.roundTells[user.id];
        const tell = readTell(text);
        room.roundTells[user.id] = { spoke: true, denied: tell.denied || !!prev?.denied };
      }

      io.to(room.roomCode).emit("room:chat", {
        userId: user.id,
        username: user.username,
        message: text,
        timestamp: new Date().toISOString(),
      });
    });

    on("game:rematch-request", () => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room || room.state !== "MATCH_FINISHED" || room.hostId !== user.id) return;

      clearPhaseTimer(room.roomCode);
      bots.clear(room.roomCode);
      room.state = "LOBBY";
      room.currentRound = 1;
      room.winnerPlayerId = undefined;
      room.roundScores = undefined;
      room.lastAnnouncement = undefined;
      room.turnEndsAt = undefined;
      room.kulukkal = undefined;
      room.confirmedRoleUsers = new Set();
      room.currentGuesserId = undefined;
      for (const p of room.players.values()) {
        p.score = 0;
        p.assignedRole = undefined;
        p.revealedRole = undefined;
        p.isReady = p.isHost || !!p.isBot;
        if (p.isBot) p.botEmotion = "CALM";
      }
      prisma.gameRoom
        .update({ where: { roomCode: room.roomCode }, data: { status: "LOBBY" } })
        .catch((err) => console.error("[Gateway] Failed to reset room:", err));
      broadcastRoomUpdate(room.roomCode);
    });

    socket.on("disconnect", () => {
      const room = roomManager.getRoomForUser(user.id);
      if (!room) return;
      const player = room.players.get(user.id);
      // Another tab of the same user may own the seat now
      if (!player || player.socketId !== socket.id) return;

      player.isConnected = false;
      player.socketId = undefined;

      if (room.state === "LOBBY") {
        // Hold the seat briefly so a page refresh does not kick the player
        const existing = lobbyGraceTimers.get(user.id);
        if (existing) clearTimeout(existing);
        lobbyGraceTimers.set(
          user.id,
          setTimeout(() => {
            lobbyGraceTimers.delete(user.id);
            const current = roomManager.getRoomForUser(user.id);
            const seat = current?.players.get(user.id);
            if (current && seat && !seat.isConnected) removeFromLobby(user.id);
          }, timings.lobbyGraceMs)
        );
      }

      if (room.state !== "LOBBY") scheduleStandIn(room, user.id);
      scheduleIdleCleanup(room);
      broadcastRoomUpdate(room.roomCode);
    });
  });

  const finalizing = new Set<string>();
  async function finalizeMatch(room: ActiveRoomState) {
    if (finalizing.has(room.roomCode)) return;
    finalizing.add(room.roomCode);
    try {
      const dbRoom = await prisma.gameRoom.findUnique({ where: { roomCode: room.roomCode } });
      if (!dbRoom) return;

      const finalScores: Record<string, number> = {};
      for (const p of room.players.values()) finalScores[p.userId] = p.score;

      await prisma.$transaction(async (tx) => {
        await tx.gameRoom.update({ where: { id: dbRoom.id }, data: { status: "FINISHED" } });

        await tx.matchResult.create({
          data: {
            gameRoomId: dbRoom.id,
            winnerId: room.winnerPlayerId || null,
            totalRounds: room.currentRound,
            finalScoreJson: JSON.stringify(finalScores),
          },
        });

        for (const p of room.players.values()) {
          if (isPureBot(p)) continue; // bots have no account and no stats
          const isWinner = p.userId === room.winnerPlayerId;
          const ratingChange = isWinner ? 25 : -10;

          if (room.isPractice) {
            // Bot matches never touch the ranked board
            await tx.practiceStat.upsert({
              where: { userId: p.userId },
              update: {
                gamesPlayed: { increment: 1 },
                wins: { increment: isWinner ? 1 : 0 },
                losses: { increment: isWinner ? 0 : 1 },
                totalPoints: { increment: p.score },
              },
              create: {
                userId: p.userId,
                gamesPlayed: 1,
                wins: isWinner ? 1 : 0,
                losses: isWinner ? 0 : 1,
                totalPoints: p.score,
              },
            });
            await tx.gamePlayer.updateMany({
              where: { gameRoomId: dbRoom.id, userId: p.userId },
              data: { score: p.score },
            });
            continue;
          }

          await tx.playerStat.upsert({
            where: { userId: p.userId },
            update: {
              gamesPlayed: { increment: 1 },
              wins: { increment: isWinner ? 1 : 0 },
              losses: { increment: isWinner ? 0 : 1 },
              totalPoints: { increment: p.score },
              rating: { increment: ratingChange },
            },
            create: {
              userId: p.userId,
              gamesPlayed: 1,
              wins: isWinner ? 1 : 0,
              losses: isWinner ? 0 : 1,
              totalPoints: p.score,
              rating: 1200 + ratingChange,
            },
          });

          await tx.gamePlayer.updateMany({
            where: { gameRoomId: dbRoom.id, userId: p.userId },
            data: { score: p.score },
          });
        }
      });
    } catch (err) {
      console.error("Failed to finalize match:", err);
    } finally {
      finalizing.delete(room.roomCode);
    }
  }

  // Lets the HTTP server stop timers on shutdown
  return {
    timings,
    shutdown() {
      for (const t of phaseTimers.values()) clearTimeout(t);
      for (const t of idleTimers.values()) clearTimeout(t);
      for (const t of lobbyGraceTimers.values()) clearTimeout(t);
      for (const t of standInTimers.values()) clearTimeout(t);
      standInTimers.clear();
      bots.shutdown();
      phaseTimers.clear();
      idleTimers.clear();
      lobbyGraceTimers.clear();
    },
  };
}

function parseCookie(cookieStr: string): Record<string, string> {
  const list: Record<string, string> = {};
  if (!cookieStr) return list;
  cookieStr.split(";").forEach((cookie) => {
    const parts = cookie.split("=");
    const key = parts.shift()?.trim();
    if (!key) return;
    try {
      list[key] = decodeURIComponent(parts.join("="));
    } catch {
      list[key] = parts.join("=");
    }
  });
  return list;
}
