import { z } from "zod";

// Roles definition
export type GameRole =
  | "RAJA"
  | "RANI"
  | "PRINCE"
  | "MANTRI"
  | "SENAPATHI"
  | "SIPAHI"
  | "CHOR";

export interface RoleConfig {
  id: GameRole;
  name: string;
  /** Tamil name and a short epithet, shown on the chit. */
  subtitle: string;
  points: number;
  /** What the holder must do, shown on their chit. */
  description: string;
}

export const DEFAULT_ROLE_CONFIGS: Record<GameRole, RoleConfig> = {
  RAJA: {
    id: "RAJA",
    name: "Raja (King)",
    subtitle: "ராஜா • The Sovereign Ruler",
    points: 1000,
    description: "The King. You play in the open: reveal yourself, then find the Rani.",
  },
  RANI: {
    id: "RANI",
    name: "Rani (Queen)",
    subtitle: "ராணி • The Royal Consort",
    points: 900,
    description: "The Queen. Stay hidden until the Raja finds you, then hunt the next title.",
  },
  PRINCE: {
    id: "PRINCE",
    name: "Prince (Ilavarasan)",
    subtitle: "இளவரசன் • The Crown Heir",
    points: 850,
    description: "The Crown Heir. Stay hidden until the Rani finds you, then hunt the Mantri. In play in 7-player courts.",
  },
  MANTRI: {
    id: "MANTRI",
    name: "Mantri (Minister)",
    subtitle: "மந்திரி • The Royal Minister",
    points: 800,
    description: "The Minister. Stay hidden until you are found, then hunt the next title. Name the wrong player and your chits are swapped!",
  },
  SENAPATHI: {
    id: "SENAPATHI",
    name: "Senapathi (Commander)",
    subtitle: "சேனாபதி • The Army Commander",
    points: 700,
    description: "The Commander. Stay hidden until the Mantri finds you, then hunt the Sipahi. In play in 6 & 7-player courts.",
  },
  SIPAHI: {
    id: "SIPAHI",
    name: "Sipahi (Soldier)",
    subtitle: "சிப்பாய் • The Royal Guard",
    points: 500,
    description: "The Soldier, last of the hunters. Stay hidden until you are found, then catch the Chor.",
  },
  CHOR: {
    id: "CHOR",
    name: "Chor (Thief)",
    subtitle: "திருடன் • The Elusive Thief",
    points: 0,
    description: "The Thief, hunted last and worth nothing. If a hunter names you by mistake, your chits are swapped and you take their title!",
  },
};

/** Roles in hierarchy order, highest first. */
export const ROLE_HIERARCHY: GameRole[] = ["RAJA", "RANI", "PRINCE", "MANTRI", "SENAPATHI", "SIPAHI", "CHOR"];

/** @deprecated The round is now a chain hunt; only the Raja reveals. Kept for older imports. */
export const ROYAL_REVEAL_ORDER: GameRole[] = ["RAJA"];

/** The rank each seeker hunts next in a court of this size (Raja -> Rani -> ... -> Chor). */
export function nextRoleInChain(role: GameRole, playerCount: number): GameRole | undefined {
  const deck = ROLES_BY_PLAYER_COUNT[playerCount] ?? ROLES_BY_PLAYER_COUNT[5];
  const i = deck.indexOf(role);
  return i >= 0 ? deck[i + 1] : undefined;
}

export const ROLES_BY_PLAYER_COUNT: Record<number, GameRole[]> = {
  5: ["RAJA", "RANI", "MANTRI", "SIPAHI", "CHOR"],
  6: ["RAJA", "RANI", "MANTRI", "SENAPATHI", "SIPAHI", "CHOR"],
  7: ["RAJA", "RANI", "PRINCE", "MANTRI", "SENAPATHI", "SIPAHI", "CHOR"],
};

export type GameState =
  | "LOBBY"
  | "STARTING"
  | "SHUFFLING" // Kulukkal: chits are gathered and shaken in the brass bowl before every round
  | "CHIT_PICKING" // Chits dealt; the Raja reveals himself
  | "GUESSING_PHASE" // The chain hunt: each seeker names who holds the next rank, down to the Chor
  | "ROUND_RESULTS" // Scores shown for the round
  | "MATCH_FINISHED";

export interface GameSettings {
  maxPlayers: number; // 5, 6, or 7
  targetScore: number; // e.g. 3000
  roundsToPlay: number; // e.g. 5
  timePerTurnSeconds: number; // e.g. 30
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  maxPlayers: 5,
  targetScore: 3000,
  roundsToPlay: 5,
  timePerTurnSeconds: 30,
};

// ---------------------------------------------------------------------------
// AI bots
// ---------------------------------------------------------------------------
export type BotDifficulty = "EASY" | "MEDIUM" | "HARD";
export type BotDifficultyPreset = BotDifficulty | "MIXED";
export type BotPace = "FAST" | "NORMAL" | "REALISTIC";
/** Seven character archetypes a bot can wear. */
export type BotArchetype = "SAGE" | "WARRIOR" | "QUEEN" | "PRINCE" | "MINISTER" | "MERCHANT" | "TRICKSTER";
/** Public mood a bot shows. Only ever set from public events, so it never leaks a hidden chit. */
export type BotEmotion = "CALM" | "THINKING" | "PROUD" | "DELIGHTED" | "VEXED";

export const BOT_ARCHETYPES: Record<BotArchetype, { label: string; icon: string }> = {
  SAGE: { label: "Sage", icon: "🧙" },
  WARRIOR: { label: "Warrior", icon: "⚔️" },
  QUEEN: { label: "Queen", icon: "👸" },
  PRINCE: { label: "Prince", icon: "🤴" },
  MINISTER: { label: "Minister", icon: "📜" },
  MERCHANT: { label: "Merchant", icon: "💰" },
  TRICKSTER: { label: "Trickster", icon: "🎭" },
};

export const BOT_EMOTIONS: Record<BotEmotion, { label: string; icon: string }> = {
  CALM: { label: "Calm", icon: "🙂" },
  THINKING: { label: "Thinking", icon: "🤔" },
  PROUD: { label: "Proud", icon: "😌" },
  DELIGHTED: { label: "Delighted", icon: "😄" },
  VEXED: { label: "Vexed", icon: "😤" },
};

// ---------------------------------------------------------------------------
// Profile avatars
// ---------------------------------------------------------------------------

/**
 * Portraits a player can wear on their profile and at the table. The id is what
 * is stored on the user. An avatar is only a face: it never reflects the secret
 * chit its owner holds.
 */
export const AVATAR_SETS: { group: string; label: string; faces: { id: string; name: string }[] }[] = (
  [
    ["raja", "Raja", ["Elder Raja", "Jolly Raja", "Warrior Raja", "Scholar Raja", "Young Raja"]],
    ["rani", "Rani", ["Elder Rani", "Youthful Rani", "Warrior Rani", "Jolly Rani", "Noble Rani"]],
    ["prince", "Prince", ["Dashing Prince", "Pampered Prince", "Scholar Prince", "Hunter Prince", "Little Prince"]],
    ["mantri", "Mantri", ["Elder Vizier", "Sharp Advisor", "Scholar Mantri", "Detective Mantri", "Eccentric Mantri"]],
    ["senapathi", "Senapathi", ["Grizzled General", "Burly Champion", "Fierce Officer", "Bald Fortress", "Jolly Chief"]],
    ["sipahi", "Sipahi", ["Teen Rookie", "Veteran Guard", "Clumsy Sentinel", "Eager Recruit", "Elder Watchman"]],
    ["chor", "Chor", ["Young Pickpocket", "Highway Bandit", "Crafty Swindler", "Night Prowler", "Old Rascal"]],
  ] as [string, string, string[]][]
).map(([group, label, names]) => ({
  group,
  label,
  faces: names.map((name, i) => ({ id: `${group}_${i + 1}`, name })),
}));

const AVATAR_NAMES = new Map(AVATAR_SETS.flatMap((s) => s.faces.map((f) => [f.id, f.name] as const)));

/** The portrait's name, or undefined when the player has not chosen one yet. */
export const avatarName = (id?: string | null): string | undefined => (id ? AVATAR_NAMES.get(id) : undefined);
export const isAvatarId = (id?: string | null): id is string => avatarName(id) !== undefined;

/** The portrait worn by a bot without a persona of its own. */
export const BOT_ARCHETYPE_AVATAR: Record<BotArchetype, string> = {
  SAGE: "mantri_1",
  WARRIOR: "senapathi_3",
  QUEEN: "rani_5",
  PRINCE: "prince_1",
  MINISTER: "mantri_2",
  MERCHANT: "raja_2",
  TRICKSTER: "mantri_5",
};

/** Curated royal personas for bot seats. */
export const BOT_PERSONAS: { name: string; archetype: BotArchetype; avatar: string }[] = [
  { name: "Chanakya AI", archetype: "MINISTER", avatar: "mantri_2" },
  { name: "Birbal AI", archetype: "TRICKSTER", avatar: "mantri_3" },
  { name: "Padmini AI", archetype: "QUEEN", avatar: "rani_2" },
  { name: "Vikram AI", archetype: "WARRIOR", avatar: "senapathi_3" },
  { name: "Devasena AI", archetype: "QUEEN", avatar: "rani_3" },
  { name: "Raghav AI", archetype: "PRINCE", avatar: "prince_1" },
  { name: "Tenali AI", archetype: "TRICKSTER", avatar: "mantri_5" },
  { name: "Vasishta AI", archetype: "SAGE", avatar: "mantri_1" },
  { name: "Kubera AI", archetype: "MERCHANT", avatar: "raja_2" },
];

/** The portrait a bot wears: its persona's own face, or one that suits its archetype. */
export const botAvatar = (name: string, archetype: BotArchetype): string =>
  BOT_PERSONAS.find((p) => p.name === name)?.avatar ?? BOT_ARCHETYPE_AVATAR[archetype];

/** Thinking delay ranges (ms) for each bot pace. */
export const BOT_PACE_MS: Record<BotPace, [number, number]> = {
  FAST: [600, 1200],
  NORMAL: [1500, 2800],
  REALISTIC: [2500, 4500],
};

/** In a hosted match a bot takes this long over its turn, so people can follow and talk. Keep it under the turn clock. */
export const BOT_HOSTED_TURN_MS = 20000;

/** Roman-numeral marker shown on a bot's crest for each difficulty. */
export const BOT_DIFFICULTY_MARK: Record<BotDifficulty, string> = { EASY: "I", MEDIUM: "II", HARD: "III" };

export const BOT_KULUKKAL_QUICK_MS = 2500;

export const BotDifficultySchema = z.enum(["EASY", "MEDIUM", "HARD"]);
export const BotArchetypeSchema = z.enum(["SAGE", "WARRIOR", "QUEEN", "PRINCE", "MINISTER", "MERCHANT", "TRICKSTER"]);

export const BotSeatSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Za-z0-9 _.'-]+$/, "Bot names can use letters, numbers, spaces and _ . ' -")
    .optional(),
  difficulty: BotDifficultySchema.optional(),
  archetype: BotArchetypeSchema.optional(),
});
export type BotSeatConfig = z.infer<typeof BotSeatSchema>;

/** A bot the host seats in the waiting room: at `seat`, or at the first empty one. */
export const AddBotSchema = BotSeatSchema.extend({ seat: z.number().int().min(0).max(6).optional() });
export type AddBotConfig = z.infer<typeof AddBotSchema>;

/**
 * POST /api/ai-matches.
 * Solo: every seat but yours is a bot (4-6 bots) and the match starts as you arrive.
 * Mixed: a private room with `botCount` bots (0 up to maxPlayers - 1); friends fill the rest.
 */
export const CreateAiMatchSchema = z
  .object({
    mode: z.enum(["SOLO", "MIXED"]).default("SOLO"),
    maxPlayers: z.number().int().min(5).max(7).default(5),
    botCount: z.number().int().min(0).max(6).optional(),
    preset: z.enum(["EASY", "MEDIUM", "HARD", "MIXED"]).default("MEDIUM"),
    pace: z.enum(["FAST", "NORMAL", "REALISTIC"]).default("NORMAL"),
    targetScore: z.number().int().min(1000).max(10000).default(3000),
    roundsToPlay: z.number().int().min(1).max(20).default(5),
    quickKulukkal: z.boolean().default(false),
    seats: z.array(BotSeatSchema).max(6).optional(),
  })
  .refine((d) => d.mode !== "SOLO" || d.botCount === undefined || d.botCount === d.maxPlayers - 1, {
    message: "In solo play every other seat is a bot",
    path: ["botCount"],
  })
  .refine((d) => d.botCount === undefined || d.botCount <= d.maxPlayers - 1, {
    message: "Too many bots for this court",
    path: ["botCount"],
  });
export type CreateAiMatchInput = z.infer<typeof CreateAiMatchSchema>;

// User & Auth Schemas
export const UsernameSchema = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(20, "Username must be at most 20 characters")
  .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores");

export const RegisterSchema = z.object({
  username: UsernameSchema,
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  confirmPassword: z.string().min(6),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

export const LoginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export const UpdateProfileSchema = z.object({
  username: UsernameSchema.optional(),
  avatar: z.string().refine(isAvatarId, "Choose one of the court portraits").optional(),
  /** The tutorial has opened for this player. It cannot be unseen. */
  tutorialSeen: z.literal(true).optional(),
});

export const ChangePasswordSchema = z.object({
  oldPassword: z.string().min(1),
  newPassword: z.string().min(6, "New password must be at least 6 characters"),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const ResetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(6),
});

// Teams Schemas
export const CreateTeamSchema = z.object({
  name: z.string().min(3).max(30),
  description: z.string().max(200).optional(),
  avatar: z.string().optional(),
});

export const JoinTeamByCodeSchema = z.object({
  inviteCode: z.string().min(4).max(10),
});

// Rooms Schemas
export const CreateRoomSchema = z.object({
  maxPlayers: z.number().int().min(5).max(7).default(5),
  isPrivate: z.boolean().default(false),
  targetScore: z.number().int().min(1000).max(10000).default(3000),
  roundsToPlay: z.number().int().min(1).max(20).default(5),
  teamId: z.string().optional(),
});

export const JoinRoomSchema = z.object({
  roomCode: z.string().min(4).max(10),
});

// Public Game Player info (Safe for all clients)
export interface PublicPlayerInfo {
  userId: string;
  playerCode: string;
  username: string;
  avatar?: string;
  /** Place round the table, counted clockwise from 0. It stays theirs when others come and go. */
  seat?: number;
  isHost: boolean;
  isReady: boolean;
  score: number;
  revealedRole?: GameRole; // Only revealed when allowed (King in KING_REVEAL, or everyone in ROUND_RESULTS)
  isConnected: boolean;
  /** AI bot seat (a stand-in keeps the human's name and is marked too). */
  isBot?: boolean;
  isStandIn?: boolean;
  botDifficulty?: BotDifficulty;
  botArchetype?: BotArchetype;
  botEmotion?: BotEmotion;
}

// Room View state sent to clients
export interface RoomStateView {
  roomCode: string;
  isPrivate: boolean;
  maxPlayers: number;
  hostId: string;
  state: GameState;
  currentRound: number;
  totalRounds: number;
  targetScore: number;
  timeRemaining?: number;
  players: PublicPlayerInfo[];
  kingPlayerId?: string;
  mantriPlayerId?: string; // Whoever caught the Chor (any title). Only set once the round is resolved
  chorPlayerId?: string; // Only set once the round is resolved
  suspectPlayerId?: string; // Player the seeker named last
  lastGuessCorrect?: boolean;
  roundScores?: Record<string, { role: GameRole; roundPoints: number; totalScore: number }>;
  winnerPlayerId?: string;

  // Turn flow. In CHIT_PICKING the current player is the Raja, who must reveal.
  // In GUESSING_PHASE it is the seeker, hunting the next rank down (currentTargetRole).
  // A right guess locks the seeker's points and the found player becomes the seeker;
  // a wrong guess swaps the two chits and the new holder of the seeker's chit hunts on.
  currentGuesserId?: string;
  currentGuesserRole?: GameRole;
  currentTargetRole?: GameRole;
  confirmedRoleUsers?: string[]; // Players whose identity is public and cannot be accused
  /** Hidden players publicly known not to hold the hunted chit (they swapped it away). */
  clearedUserIds?: string[];
  /** How many guesses have been made this round (for client animations). */
  guessCount?: number;
  /** The last guess this round: who named whom, and whether it was right. */
  lastGuess?: { guesserId: string; suspectId: string; correct: boolean; targetRole: GameRole };
  lastAnnouncement?: string;

  // Kulukkal (shuffle) phase, present while state === "SHUFFLING".
  // remainingMs is measured on the server at broadcast time so every client stays in sync.
  kulukkal?: KulukkalInfo;

  // Active turn timer (Raja reveal or chain guess). Milliseconds left at broadcast time.
  turnEndsInMs?: number;
  turnDurationMs?: number;

  /** A court with any AI bot: results count toward practice stats only, never the ranked board. */
  isPractice?: boolean;
  botPace?: BotPace;
  /** Disconnected humans are replaced by a stand-in bot after the grace period. */
  autoStandIn?: boolean;
  /** Made by matchmaking: the match begins by itself once everybody has reached the table. */
  gathering?: boolean;
}

export interface KulukkalInfo {
  round: number;
  seed: number; // shared seed so every client plays the identical toss choreography
  durationMs: number;
  remainingMs: number;
}

/** Server timing defaults (milliseconds). */
export const GAME_TIMINGS = {
  kulukkalMs: 7000,
  roundReviewMs: 6500,
  turnMs: 30000,
  /** How long a matchmade table waits for everybody to arrive. */
  gatherMs: 25000,
} as const;

// Private Player Chit - only sent securely to the specific player!
export interface PrivateChitData {
  role: GameRole;
  roleConfig: RoleConfig;
}

// Socket Events Definition
export interface ServerToClientEvents {
  "room:state": (state: RoomStateView) => void;
  "room:player-joined": (player: PublicPlayerInfo) => void;
  "room:player-left": (userId: string) => void;
  "room:chat": (data: { userId: string; username: string; message: string; timestamp: string }) => void;
  "game:chit-assigned": (chit: PrivateChitData) => void;
  "game:round-ended": (result: {
    round: number;
    mantriId: string;
    chorId: string;
    suspectId: string;
    isCorrect: boolean;
    scores: Record<string, number>;
    roles: Record<string, GameRole>;
  }) => void;
  "game:match-finished": (data: { winnerId: string; finalScores: Record<string, number> }) => void;
  "room:left": () => void;
  "error:message": (error: { code: string; message: string }) => void;
}

export interface ClientToServerEvents {
  "room:join": (roomCode: string) => void;
  "room:leave": () => void;
  "room:toggle-ready": () => void;
  "room:start-game": () => void;
  "game:reveal-royal": () => void;
  "game:make-guess": (suspectUserId: string) => void;
  "room:send-chat": (message: string) => void;
  "game:rematch-request": () => void;
  // Host-only bot seat controls (waiting chamber)
  "room:add-bot": (bot?: AddBotConfig) => void;
  "room:remove-bot": (botId?: string) => void;
  "room:fill-bots": (difficulty?: BotDifficulty) => void;
  "room:set-bot-difficulty": (botId: string, difficulty: BotDifficulty) => void;
  "room:set-auto-stand-in": (enabled: boolean) => void;
  // Host-only, mid-match: hand a disconnected player's seat to a stand-in bot
  "room:replace-with-bot": (userId: string) => void;
}
