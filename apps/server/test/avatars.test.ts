import { describe, it, expect } from "vitest";
import {
  AVATAR_SETS,
  BOT_ARCHETYPE_AVATAR,
  BOT_PERSONAS,
  UpdateProfileSchema,
  avatarName,
  botAvatar,
  isAvatarId,
} from "@raja-rani/shared";
import fs from "fs";
import path from "path";
import { RoomManager } from "../src/game/RoomManager";
import type { ActiveRoomState } from "../src/game/GameEngine";

const ids = AVATAR_SETS.flatMap((s) => s.faces.map((f) => f.id));

describe("profile avatars", () => {
  it("offers seven families of five different portraits", () => {
    expect(AVATAR_SETS).toHaveLength(7);
    expect(AVATAR_SETS.every((s) => s.faces.length === 5)).toBe(true);
    expect(new Set(ids).size).toBe(35);
  });

  it("has both pictures for every portrait", () => {
    const dir = path.resolve(__dirname, "../../web/public/images/avatars");
    for (const id of ids) {
      const file = path.join(dir, id.replace("_", "-"));
      expect(fs.existsSync(`${file}.webp`), id).toBe(true);
      expect(fs.existsSync(`${file}-face.webp`), id).toBe(true);
    }
  });

  it("only accepts portraits from the list", () => {
    expect(UpdateProfileSchema.safeParse({ avatar: "rani_3" }).success).toBe(true);
    for (const bad of ["rani_6", "raja_0", "avatar_1", "https://example.com/a.png", "../raja_1", "constructor", ""]) {
      expect(UpdateProfileSchema.safeParse({ avatar: bad }).success, bad).toBe(false);
    }
    expect(avatarName("raja_3")).toBe("Warrior Raja");
    expect(avatarName("avatar_1")).toBeUndefined();
  });

  it("gives every bot a real portrait", () => {
    for (const p of BOT_PERSONAS) expect(isAvatarId(botAvatar(p.name, p.archetype)), p.name).toBe(true);
    expect(Object.values(BOT_ARCHETYPE_AVATAR).every(isAvatarId)).toBe(true);
    expect(botAvatar("Someone AI", "SAGE")).toBe(BOT_ARCHETYPE_AVATAR.SAGE);
  });

  it("shows a changed portrait when a seated player joins again", async () => {
    const rm = new (RoomManager as any)() as RoomManager;
    const user = { id: "u1", username: "Asha", playerCode: "RR1", avatar: "avatar_1" };
    const seat = { userId: "u1", username: "Asha", avatar: "avatar_1", isConnected: false };
    const room = { roomCode: "AVATAR", state: "LOBBY", maxPlayers: 5, players: new Map([["u1", seat]]) };
    (rm as any).rooms.set("AVATAR", room as unknown as ActiveRoomState);
    await rm.joinRoom("avatar", { ...user, avatar: "rani_3" });
    expect(room.players.get("u1")!.avatar).toBe("rani_3");
    expect(room.players.size).toBe(1);
  });
});
