import { Router, Response } from "express";
import {
  CreateRoomSchema,
  CreateAiMatchSchema,
  BOT_HOSTED_TURN_MS,
  BOT_KULUKKAL_QUICK_MS,
  type BotDifficulty,
} from "@raja-rani/shared";
import { RoomManager } from "../game/RoomManager";
import { MatchmakingQueue } from "../game/MatchmakingQueue";
import { requireAuth, AuthenticatedRequest } from "../middleware/auth";
import { prisma } from "../db";

const router = Router();
const roomManager = RoomManager.getInstance();
const matchmaking = MatchmakingQueue.getInstance();

// POST /api/rooms (Create Room)
router.post("/rooms", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const parseResult = CreateRoomSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ success: false, error: "Invalid room parameters", details: parseResult.error.errors });
    }

    const { maxPlayers, isPrivate, targetScore, roundsToPlay, teamId } = parseResult.data;

    const roomState = await roomManager.createRoom(
      {
        id: req.user!.id,
        username: req.user!.username,
        playerCode: req.user!.playerCode,
        avatar: req.user!.avatar,
      },
      { maxPlayers, isPrivate, targetScore, roundsToPlay, teamId, botTurnMs: BOT_HOSTED_TURN_MS }
    );

    return res.status(201).json({
      success: true,
      roomCode: roomState.roomCode,
      room: {
        roomCode: roomState.roomCode,
        maxPlayers: roomState.maxPlayers,
        isPrivate: roomState.isPrivate,
      },
    });
  } catch (error) {
    console.error("Create room error:", error);
    return res.status(500).json({ success: false, error: "Failed to create game room" });
  }
});

// POST /api/ai-matches (one-click court with AI bots)
// SOLO fills every other seat with bots and starts once you arrive;
// MIXED opens a private room with some bots and leaves the rest for friends.
const MIXED_ORDER: BotDifficulty[] = ["EASY", "MEDIUM", "HARD"];
router.post("/ai-matches", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = CreateAiMatchSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: parsed.error.errors[0]?.message || "Invalid bot match settings",
      details: parsed.error.errors,
    });
  }
  const opts = parsed.data;
  const botCount = opts.mode === "SOLO" ? opts.maxPlayers - 1 : opts.botCount ?? opts.maxPlayers - 1;

  // Leave any waiting room first so the user is only seated once
  const existing = roomManager.getRoomForUser(req.user!.id);
  if (existing && existing.state !== "LOBBY" && existing.state !== "MATCH_FINISHED") {
    return res.status(409).json({ success: false, error: "Finish or leave your current match first" });
  }
  if (existing) roomManager.leaveRoom(req.user!.id);

  try {
    const room = await roomManager.createRoom(
      {
        id: req.user!.id,
        username: req.user!.username,
        playerCode: req.user!.playerCode,
        avatar: req.user!.avatar,
      },
      {
        maxPlayers: opts.maxPlayers,
        isPrivate: true,
        targetScore: opts.targetScore,
        roundsToPlay: opts.roundsToPlay,
        botPace: opts.pace,
        kulukkalMs: opts.quickKulukkal ? BOT_KULUKKAL_QUICK_MS : undefined,
        autoStart: opts.mode === "SOLO",
        autoStandIn: opts.mode === "MIXED",
      }
    );
    for (let i = 0; i < botCount; i++) {
      const seat = opts.seats?.[i] ?? {};
      const preset = opts.preset === "MIXED" ? MIXED_ORDER[i % MIXED_ORDER.length] : opts.preset;
      roomManager.addBot(room, seat, preset);
    }
    return res.status(201).json({ success: true, roomCode: room.roomCode, botCount, mode: opts.mode });
  } catch (error: any) {
    console.error("Create AI match error:", error);
    return res.status(500).json({ success: false, error: "Failed to open the AI court" });
  }
});

// GET /api/rooms (Browse Public Rooms)
router.get("/rooms", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const list = roomManager.listPublicRooms();
    // A match this player walked out of: their seat is kept, so the lobby can lead them back
    const mine = roomManager.getRoomForUser(req.user!.id);
    const inPlay = mine && mine.state !== "LOBBY" && mine.state !== "MATCH_FINISHED";
    return res.json({ success: true, rooms: list, activeRoomCode: inPlay ? mine.roomCode : null });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Failed to fetch public rooms" });
  }
});

// GET /api/rooms/:roomCode (Get Room info)
router.get("/rooms/:roomCode", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { roomCode } = req.params;
    const room = roomManager.getRoom(roomCode);
    if (!room) {
      return res.status(404).json({ success: false, error: "Room not found or expired" });
    }

    return res.json({
      success: true,
      room: {
        roomCode: room.roomCode,
        maxPlayers: room.maxPlayers,
        currentPlayers: room.players.size,
        isPrivate: room.isPrivate,
        state: room.state,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Failed to fetch room" });
  }
});

// POST /api/rooms/:roomCode/join
router.post("/rooms/:roomCode/join", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { roomCode } = req.params;
    const room = await roomManager.joinRoom(roomCode, {
      id: req.user!.id,
      username: req.user!.username,
      playerCode: req.user!.playerCode,
      avatar: req.user!.avatar,
    });

    return res.json({
      success: true,
      message: "Joined room successfully",
      roomCode: room.roomCode,
    });
  } catch (error: any) {
    return res.status(400).json({ success: false, error: error.message || "Failed to join room" });
  }
});

// POST /api/rooms/:roomCode/leave
router.post("/rooms/:roomCode/leave", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    roomManager.leaveRoom(req.user!.id);
    return res.json({ success: true, message: "Left room" });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Failed to leave room" });
  }
});

// Matchmaking. The lobby repeats this call every few seconds while the player waits:
// it keeps their place in the line, and answers with the room once a table is ready.
router.post("/matchmaking/join", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const groupSize = Number(req.body.groupSize) || 5;
    if (![5, 6, 7].includes(groupSize)) {
      return res.status(400).json({ success: false, error: "Group size must be 5, 6, or 7" });
    }

    const result = await matchmaking.seek(
      {
        id: req.user!.id,
        username: req.user!.username,
        playerCode: req.user!.playerCode,
        avatar: req.user!.avatar,
      },
      groupSize
    );

    if (result.kind === "seated-elsewhere") {
      return res.status(409).json({ success: false, error: "You already have a seat at another table" });
    }
    return res.json({
      success: true,
      matched: result.kind === "matched",
      roomCode: result.kind === "matched" ? result.roomCode : undefined,
      status: result.kind === "waiting" ? result.status : { inQueue: false },
    });
  } catch (error) {
    console.error("Matchmaking error:", error);
    return res.status(500).json({ success: false, error: "Matchmaking error" });
  }
});

router.post("/matchmaking/cancel", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    matchmaking.cancel(req.user!.id);
    return res.json({ success: true, message: "Removed from matchmaking queue" });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Failed to cancel matchmaking" });
  }
});

router.get("/matchmaking/status", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const status = matchmaking.getQueueStatus(req.user!.id);
    return res.json({ success: true, status });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Failed to get queue status" });
  }
});

// Leaderboard. ?board=practice lists bot-match results; the default is the ranked, human-only board.
router.get("/leaderboard", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.query.board === "practice") {
      const rows = await prisma.practiceStat.findMany({
        take: 25,
        where: { gamesPlayed: { gt: 0 } },
        orderBy: [{ wins: "desc" }, { totalPoints: "desc" }, { gamesPlayed: "asc" }],
        include: { user: { select: { id: true, username: true, playerCode: true, avatar: true } } },
      });
      return res.json({
        success: true,
        board: "practice",
        leaderboard: rows.map((stat, idx) => ({
          rank: idx + 1,
          userId: stat.user.id,
          username: stat.user.username,
          playerCode: stat.user.playerCode,
          avatar: stat.user.avatar,
          rating: null,
          wins: stat.wins,
          losses: stat.losses,
          totalPoints: stat.totalPoints,
          gamesPlayed: stat.gamesPlayed,
        })),
      });
    }

    const topPlayers = await prisma.playerStat.findMany({
      take: 25,
      where: { gamesPlayed: { gt: 0 } },
      orderBy: [{ rating: "desc" }, { wins: "desc" }, { totalPoints: "desc" }],
      include: {
        user: {
          select: {
            id: true,
            username: true,
            playerCode: true,
            avatar: true,
          },
        },
      },
    });

    return res.json({
      success: true,
      board: "ranked",
      leaderboard: topPlayers.map((stat, idx) => ({
        rank: idx + 1,
        userId: stat.user.id,
        username: stat.user.username,
        playerCode: stat.user.playerCode,
        avatar: stat.user.avatar,
        rating: stat.rating,
        wins: stat.wins,
        losses: stat.losses,
        totalPoints: stat.totalPoints,
        gamesPlayed: stat.gamesPlayed,
      })),
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Failed to fetch leaderboard" });
  }
});

// Match history
router.get("/matches/history", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const history = await prisma.gamePlayer.findMany({
      where: { userId: req.user!.id },
      take: 20,
      orderBy: { joinedAt: "desc" },
      include: {
        gameRoom: {
          include: {
            matchResults: true,
            players: {
              include: {
                user: { select: { id: true, username: true, playerCode: true } },
              },
            },
          },
        },
      },
    });

    return res.json({
      success: true,
      history: history.map((h) => ({
        roomId: h.gameRoomId,
        roomCode: h.gameRoom.roomCode,
        playedAt: h.joinedAt,
        myScore: h.score,
        myRole: h.role,
        status: h.gameRoom.status,
        matchResult: h.gameRoom.matchResults[0] || null,
        players: h.gameRoom.players.map((p) => ({
          userId: p.userId,
          username: p.user.username,
          score: p.score,
          role: p.role,
        })),
      })),
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: "Failed to load match history" });
  }
});

export default router;
