import crypto from "crypto";
import { ActiveRoomState, ActivePlayerState, GameEngine, isPureBot } from "./GameEngine";
import { prisma } from "../db";
import { generateRoomCode } from "../utils/crypto";
import { BOT_PERSONAS, botAvatar, AddBotConfig, BotDifficulty, BotPace } from "@raja-rani/shared";

const BOT_DIFFICULTIES: BotDifficulty[] = ["EASY", "MEDIUM", "HARD"];

export interface CreateRoomOptions {
  maxPlayers?: number;
  isPrivate?: boolean;
  targetScore?: number;
  roundsToPlay?: number;
  teamId?: string;
  botPace?: BotPace;
  botTurnMs?: number;
  kulukkalMs?: number;
  autoStart?: boolean;
  autoStandIn?: boolean;
  gathering?: boolean;
}

export class RoomManager {
  private static instance: RoomManager;
  private rooms: Map<string, ActiveRoomState> = new Map(); // roomCode -> ActiveRoomState
  private userToRoom: Map<string, string> = new Map(); // userId -> roomCode

  private constructor() {}

  public static getInstance(): RoomManager {
    if (!RoomManager.instance) {
      RoomManager.instance = new RoomManager();
    }
    return RoomManager.instance;
  }

  public getRoom(roomCode: string): ActiveRoomState | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  public getRoomForUser(userId: string): ActiveRoomState | undefined {
    const code = this.userToRoom.get(userId);
    if (!code) return undefined;
    return this.rooms.get(code);
  }

  public async createRoom(
    hostUser: { id: string; username: string; playerCode: string; avatar: string },
    options: CreateRoomOptions
  ): Promise<ActiveRoomState> {
    let roomCode = generateRoomCode();
    while (this.rooms.has(roomCode)) {
      roomCode = generateRoomCode();
    }

    const maxPlayers = options.maxPlayers || 5;
    const isPrivate = options.isPrivate ?? false;
    const targetScore = options.targetScore || 3000;
    const roundsToPlay = options.roundsToPlay || 5;

    // Persist in DB
    const dbRoom = await prisma.gameRoom.create({
      data: {
        roomCode,
        hostId: hostUser.id,
        isPrivate,
        status: "LOBBY",
        maxPlayers,
        targetScore,
        roundsToPlay,
        teamId: options.teamId || null,
      },
    });

    const hostPlayer: ActivePlayerState = {
      userId: hostUser.id,
      playerCode: hostUser.playerCode,
      username: hostUser.username,
      avatar: hostUser.avatar,
      seat: 0,
      isHost: true,
      isReady: true,
      score: 0,
      isConnected: !options.gathering,
    };

    const roomState: ActiveRoomState = {
      roomCode,
      isPrivate,
      maxPlayers,
      hostId: hostUser.id,
      state: "LOBBY",
      currentRound: 1,
      totalRounds: roundsToPlay,
      targetScore,
      players: new Map([[hostUser.id, hostPlayer]]),
      botPace: options.botPace ?? "NORMAL",
      botTurnMs: options.botTurnMs,
      kulukkalMs: options.kulukkalMs,
      autoStart: options.autoStart,
      autoStandIn: options.autoStandIn ?? false,
      gathering: options.gathering,
    };

    this.rooms.set(roomCode, roomState);
    this.userToRoom.set(hostUser.id, roomCode);

    // Also persist host in GamePlayer
    await prisma.gamePlayer.upsert({
      where: {
        gameRoomId_userId: {
          gameRoomId: dbRoom.id,
          userId: hostUser.id,
        },
      },
      update: { isReady: true, status: "ACTIVE" },
      create: {
        gameRoomId: dbRoom.id,
        userId: hostUser.id,
        isReady: true,
        status: "ACTIVE",
      },
    });

    return roomState;
  }

  public async joinRoom(
    roomCode: string,
    user: { id: string; username: string; playerCode: string; avatar: string }
  ): Promise<ActiveRoomState> {
    const code = roomCode.toUpperCase();
    const room = this.rooms.get(code);

    if (!room) {
      throw new Error("Room not found");
    }

    if (room.state !== "LOBBY" && !room.players.has(user.id)) {
      throw new Error("Match has already started in this room");
    }

    if (!room.players.has(user.id) && room.players.size >= room.maxPlayers) {
      throw new Error("Room is already full");
    }

    const existingPlayer = room.players.get(user.id);
    if (existingPlayer) {
      existingPlayer.isConnected = true;
      existingPlayer.username = user.username; // they may have changed name or portrait since
      existingPlayer.avatar = user.avatar;
      // Back from a drop: take the seat back from the stand-in bot
      if (existingPlayer.isStandIn) {
        existingPlayer.isBot = false;
        existingPlayer.isStandIn = false;
        existingPlayer.botDifficulty = undefined;
        existingPlayer.botArchetype = undefined;
        existingPlayer.botEmotion = undefined;
      }
      this.userToRoom.set(user.id, code);
      return room;
    }

    // Matchmaking seats people who asked to play, before they reach the table
    const isReady = !!room.gathering;
    const newPlayer: ActivePlayerState = {
      userId: user.id,
      playerCode: user.playerCode,
      username: user.username,
      avatar: user.avatar,
      seat: this.firstEmptySeat(room),
      isHost: false,
      isReady,
      score: 0,
      isConnected: !room.gathering,
    };

    room.players.set(user.id, newPlayer);
    this.userToRoom.set(user.id, code);

    // Save to DB
    const dbRoom = await prisma.gameRoom.findUnique({ where: { roomCode: code } });
    if (dbRoom) {
      await prisma.gamePlayer.upsert({
        where: {
          gameRoomId_userId: {
            gameRoomId: dbRoom.id,
            userId: user.id,
          },
        },
        update: { isReady, status: "ACTIVE" },
        create: {
          gameRoomId: dbRoom.id,
          userId: user.id,
          isReady,
          status: "ACTIVE",
        },
      });
    }

    return room;
  }

  public leaveRoom(userId: string): { roomCode: string; roomDeleted: boolean; newHostId?: string } | null {
    const code = this.userToRoom.get(userId);
    if (!code) return null;

    const room = this.rooms.get(code);
    if (!room) {
      this.userToRoom.delete(userId);
      return null;
    }

    room.players.delete(userId);
    this.userToRoom.delete(userId);

    // A court of bots alone closes with the last human
    if (this.humanCount(room) === 0) {
      this.deleteRoom(code);
      return { roomCode: code, roomDeleted: true };
    }

    // Reassign host if host left (always to a human)
    let newHostId: string | undefined;
    if (room.hostId === userId) {
      const firstRemaining = Array.from(room.players.values()).find((p) => !p.isBot);
      if (firstRemaining) {
        room.hostId = firstRemaining.userId;
        firstRemaining.isHost = true;
        firstRemaining.isReady = true;
        newHostId = firstRemaining.userId;
      }
    }

    return { roomCode: code, roomDeleted: false, newHostId };
  }

  // Removes a room and every user mapping that points at it
  public deleteRoom(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return;
    for (const userId of room.players.keys()) {
      if (this.userToRoom.get(userId) === code) this.userToRoom.delete(userId);
    }
    this.rooms.delete(code);
  }

  // Detaches a user from a room without removing their seat (used when leaving mid-match)
  public detachUser(userId: string): void {
    this.userToRoom.delete(userId);
  }

  // ---------------------------------------------------------------------------
  // AI bot seats
  // ---------------------------------------------------------------------------
  public humanCount(room: ActiveRoomState): number {
    let n = 0;
    for (const p of room.players.values()) if (!isPureBot(p)) n++;
    return n;
  }

  public botCount(room: ActiveRoomState): number {
    let n = 0;
    for (const p of room.players.values()) if (isPureBot(p)) n++;
    return n;
  }

  private firstEmptySeat(room: ActiveRoomState): number {
    const taken = new Set(Array.from(room.players.values()).map((p) => p.seat));
    let seat = 0;
    while (taken.has(seat)) seat++;
    return seat;
  }

  /** Seats a bot in a waiting room. Throws when the seat or the court is taken, or a match is on. */
  public addBot(room: ActiveRoomState, config: AddBotConfig = {}, fallback: BotDifficulty = "MEDIUM"): ActivePlayerState {
    if (room.state !== "LOBBY") throw new Error("Bots can only take a seat before the match begins");
    if (room.players.size >= room.maxPlayers) throw new Error("Every throne is already taken");
    const seat = config.seat ?? this.firstEmptySeat(room);
    if (seat >= room.maxPlayers) throw new Error("There is no such seat in this court");
    if (Array.from(room.players.values()).some((p) => p.seat === seat)) throw new Error("That seat is already taken");

    const taken = new Set(Array.from(room.players.values()).map((p) => p.username.toLowerCase()));
    let name = config.name?.trim();
    let archetype = config.archetype;
    if (!name || taken.has(name.toLowerCase())) {
      const persona = BOT_PERSONAS.find((p) => !taken.has(p.name.toLowerCase()));
      name = persona?.name ?? `Courtier ${room.players.size + 1} AI`;
      archetype ??= persona?.archetype;
    }
    archetype ??= BOT_PERSONAS.find((p) => p.name === name)?.archetype ?? "SAGE";

    const id = `bot_${crypto.randomBytes(6).toString("hex")}`;
    const bot: ActivePlayerState = {
      userId: id,
      playerCode: `BOT${id.slice(4, 8).toUpperCase()}`,
      username: name,
      avatar: botAvatar(name, archetype),
      seat,
      isHost: false,
      isReady: true,
      score: 0,
      isConnected: true,
      isBot: true,
      botDifficulty: config.difficulty ?? fallback,
      botArchetype: archetype,
      botEmotion: "CALM",
    };
    room.players.set(id, bot);
    return bot;
  }

  /** Removes a bot (the newest one when no id is given). */
  public removeBot(room: ActiveRoomState, botId?: string): void {
    if (room.state !== "LOBBY") throw new Error("Bots can only leave before the match begins");
    const bots = Array.from(room.players.values()).filter(isPureBot);
    const target = botId ? bots.find((b) => b.userId === botId) : bots[bots.length - 1];
    if (!target) throw new Error("There is no such bot in this court");
    room.players.delete(target.userId);
  }

  /** Fills every empty seat with bots; returns how many joined. */
  public fillWithBots(room: ActiveRoomState, difficulty: BotDifficulty = "MEDIUM"): number {
    let added = 0;
    while (room.players.size < room.maxPlayers) {
      this.addBot(room, { difficulty });
      added++;
    }
    return added;
  }

  public setBotDifficulty(room: ActiveRoomState, botId: string, difficulty: BotDifficulty): void {
    if (!BOT_DIFFICULTIES.includes(difficulty)) throw new Error("Unknown difficulty");
    const bot = room.players.get(botId);
    if (!bot || !bot.isBot) throw new Error("There is no such bot in this court");
    bot.botDifficulty = difficulty;
  }

  /** Mid-match: a stand-in bot plays a disconnected human's seat until they return. */
  public makeStandIn(room: ActiveRoomState, userId: string, difficulty: BotDifficulty = "MEDIUM"): ActivePlayerState {
    const p = room.players.get(userId);
    if (!p) throw new Error("That player is not in this court");
    if (p.isBot) throw new Error("That seat is already played by a bot");
    if (p.isConnected) throw new Error("Only a disconnected player's seat can be handed to a stand-in");
    p.isBot = true;
    p.isStandIn = true;
    p.botDifficulty = difficulty;
    p.botArchetype = "MINISTER";
    p.botEmotion = "CALM";
    return p;
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public listPublicRooms(): { roomCode: string; maxPlayers: number; currentPlayers: number; hostUsername: string }[] {
    const list: { roomCode: string; maxPlayers: number; currentPlayers: number; hostUsername: string }[] = [];
    for (const room of this.rooms.values()) {
      if (!room.isPrivate && room.state === "LOBBY" && !room.gathering) {
        const host = room.players.get(room.hostId);
        list.push({
          roomCode: room.roomCode,
          maxPlayers: room.maxPlayers,
          currentPlayers: room.players.size,
          hostUsername: host?.username || "Unknown",
        });
      }
    }
    return list;
  }
}
