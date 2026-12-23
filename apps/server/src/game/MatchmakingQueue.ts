import { RoomManager } from "./RoomManager";
import type { ActiveRoomState } from "./GameEngine";

export interface QueuePlayer {
  id: string;
  username: string;
  playerCode: string;
  avatar: string;
}

interface QueueEntry {
  user: QueuePlayer;
  /** When this player's page last said it is still waiting. */
  lastSeen: number;
}

export interface QueueStatus {
  inQueue: boolean;
  groupSize?: number;
  position?: number;
  totalInQueue?: number;
}

export type SeekResult =
  /** A table is ready for this player. */
  | { kind: "matched"; roomCode: string }
  | { kind: "waiting"; status: QueueStatus }
  /** They already have a seat at another table. */
  | { kind: "seated-elsewhere" };

/** Whoever runs the tables (the socket gateway) hears about them here. */
interface QueueHost {
  /** A table was made, and its players are on their way. */
  onTable: (room: ActiveRoomState) => void;
  /** A player gave up the seat they had just been given. */
  onDecline: (userId: string) => void;
}

/**
 * A waiting page asks again every few seconds. One that has been silent this long is closed,
 * asleep or offline, and must not be given a seat others would wait for.
 */
const FORGET_AFTER_MS = 12_000;

/** Players waiting for a match with strangers, one line for each court size. */
export class MatchmakingQueue {
  private static instance: MatchmakingQueue;
  private queues: Map<number, QueueEntry[]> = new Map([
    [5, []],
    [6, []],
    [7, []],
  ]);
  /** Out of the line, with their table still being made: userId -> court size. */
  private seating: Map<string, number> = new Map();
  private host?: QueueHost;

  private constructor() {}

  public static getInstance(): MatchmakingQueue {
    if (!MatchmakingQueue.instance) {
      MatchmakingQueue.instance = new MatchmakingQueue();
    }
    return MatchmakingQueue.instance;
  }

  public attach(host: QueueHost): void {
    this.host = host;
  }

  /**
   * "I am looking for a match of this size." Sent once to join the line, then every few seconds
   * to keep the place and to hear whether a table is ready.
   */
  public async seek(user: QueuePlayer, groupSize: number): Promise<SeekResult> {
    if (!this.queues.has(groupSize)) throw new Error("Group size must be 5, 6, or 7");
    if (this.seating.has(user.id)) return this.answer(user.id);

    const rooms = RoomManager.getInstance();
    const room = rooms.getRoomForUser(user.id);
    if (room?.gathering) return this.answer(user.id);
    if (room) {
      const playing = room.state !== "LOBBY" && room.state !== "MATCH_FINISHED";
      // Someone already in line who has a seat now took it in another tab: it wins
      if (this.dequeue(user.id) || playing) return { kind: "seated-elsewhere" };
      rooms.leaveRoom(user.id);
    }

    const line = this.queues.get(groupSize)!;
    const entry = line.find((e) => e.user.id === user.id);
    if (entry) {
      entry.user = user;
      entry.lastSeen = Date.now();
    } else {
      this.dequeue(user.id); // from another line
      line.push({ user, lastSeen: Date.now() });
    }

    await this.seatNext(groupSize);
    return this.answer(user.id);
  }

  /** Leaves the line, or gives up a seat at a table that has not begun. */
  public cancel(userId: string): void {
    this.dequeue(userId);
    if (RoomManager.getInstance().getRoomForUser(userId)?.gathering) this.host?.onDecline(userId);
  }

  public getQueueStatus(userId: string): QueueStatus {
    const seatingFor = this.seating.get(userId);
    if (seatingFor) return { inQueue: true, groupSize: seatingFor, position: 1, totalInQueue: seatingFor };
    for (const [groupSize, line] of this.queues) {
      const index = line.findIndex((e) => e.user.id === userId);
      if (index !== -1) return { inQueue: true, groupSize, position: index + 1, totalInQueue: line.length };
    }
    return { inQueue: false };
  }

  private answer(userId: string): SeekResult {
    // Nobody is sent to a table before every seat at it is laid
    const room = this.seating.has(userId) ? undefined : RoomManager.getInstance().getRoomForUser(userId);
    return room?.gathering
      ? { kind: "matched", roomCode: room.roomCode }
      : { kind: "waiting", status: this.getQueueStatus(userId) };
  }

  private dequeue(userId: string): boolean {
    for (const line of this.queues.values()) {
      const index = line.findIndex((e) => e.user.id === userId);
      if (index !== -1) {
        line.splice(index, 1);
        return true;
      }
    }
    return false;
  }

  /** Seats the first players in line together, once there are enough of them. */
  private async seatNext(groupSize: number): Promise<void> {
    const rooms = RoomManager.getInstance();
    const cutoff = Date.now() - FORGET_AFTER_MS;
    const line = this.queues.get(groupSize)!.filter((e) => e.lastSeen >= cutoff);
    this.queues.set(groupSize, line);
    // Someone may have sat down elsewhere since. They hear about it when their page next asks.
    const group = line.filter((e) => !rooms.getRoomForUser(e.user.id)).slice(0, groupSize);
    if (group.length < groupSize) return;

    // Out of the line before anything is awaited, so nobody can be seated twice
    this.queues.set(groupSize, line.filter((e) => !group.includes(e)));
    for (const e of group) this.seating.set(e.user.id, groupSize);

    let room: ActiveRoomState | undefined;
    try {
      const [first, ...others] = group;
      room = await rooms.createRoom(first.user, {
        maxPlayers: groupSize,
        isPrivate: false,
        targetScore: 3000,
        roundsToPlay: 5,
        autoStart: true,
        gathering: true,
      });
      for (const e of others) await rooms.joinRoom(room.roomCode, e.user);
      this.host?.onTable(room);
    } catch (err) {
      console.error("[Matchmaking] Could not set the table:", err);
      if (room) rooms.deleteRoom(room.roomCode);
      // Back to the front, to be tried again the next time one of them asks
      this.queues.get(groupSize)!.unshift(...group);
    } finally {
      for (const e of group) this.seating.delete(e.user.id);
    }
  }
}
