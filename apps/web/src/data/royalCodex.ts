/**
 * THE ROYAL CODEX – content for the /rules page.
 *
 * Edit the rules here; the book components only render this data.
 *
 * Every gameplay rule below was checked against the live game code
 * (packages/shared/src/index.ts, apps/server/src/game/GameEngine.ts,
 * apps/server/src/game/RoomManager.ts, apps/server/src/socket/gateway.ts).
 * Numbers come straight from the shared game constants, so a change to
 * points, timings or player counts shows up in the Codex automatically.
 *
 * Anything the code does not define yet is marked `draft: true`. Those
 * items render with an "Editable placeholder" tag in the book until you
 * confirm or rewrite them and remove the flag.
 */
import {
  DEFAULT_GAME_SETTINGS,
  DEFAULT_ROLE_CONFIGS,
  GAME_TIMINGS,
  ROLES_BY_PLAYER_COUNT,
  type GameRole,
} from "@raja-rani/shared";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A rule line. Pass an object with `draft: true` for an unconfirmed rule. */
export type CodexItem = string | { text: string; draft?: boolean };

export type CodexBlock =
  | { type: "paragraph"; heading?: string; text: string; draft?: boolean }
  | { type: "steps"; heading?: string; items: CodexItem[] }
  | { type: "list"; heading?: string; items: CodexItem[]; tone?: "allowed" | "forbidden" }
  | { type: "roles"; heading?: string }
  | { type: "characters"; heading?: string; cast: { role: GameRole; text: string }[] }
  | { type: "chain"; heading?: string; playerCount: 5 | 6 | 7; note?: string }
  | { type: "scoring"; heading?: string };

export type CodexIcon =
  | "crown"
  | "target"
  | "seats"
  | "bowl"
  | "chain"
  | "scales"
  | "trophy"
  | "scroll"
  | "oath";

export interface CodexChapter {
  id: string;
  number: number;
  title: string;
  icon: CodexIcon;
  /** "gameplay" chapters hold the laws of play; "conduct" holds multiplayer regulations. */
  category: "introduction" | "gameplay" | "conduct";
  /** Opening paragraph, printed with a drop cap. */
  intro: string;
  /** Blocks printed on the left page, under the chapter title and intro. */
  left: CodexBlock[];
  /** Blocks printed on the right page. */
  right: CodexBlock[];
}

export interface CodexOath {
  id: string;
  title: string;
  message: string;
  pledges: string[];
  checkboxLabel: string;
  buttonLabel: string;
}

// ---------------------------------------------------------------------------
// Values taken from the game code
// ---------------------------------------------------------------------------

const pts = (role: GameRole) => DEFAULT_ROLE_CONFIGS[role].points.toLocaleString("en-IN");
const turnSeconds = Math.round(GAME_TIMINGS.turnMs / 1000);
const kulukkalSeconds = Math.round(GAME_TIMINGS.kulukkalMs / 1000);
const targetScore = DEFAULT_GAME_SETTINGS.targetScore.toLocaleString("en-IN");
const defaultRounds = DEFAULT_GAME_SETTINGS.roundsToPlay;

// Room limits from CreateRoomSchema in packages/shared/src/index.ts
const ROOM_LIMITS = { minPlayers: 5, maxPlayers: 7, minTarget: "1,000", maxTarget: "10,000", minRounds: 1, maxRounds: 20 };
// Server defaults from apps/server/src/socket/gateway.ts (LOBBY_GRACE_MS, IDLE_ROOM_MS)
const LOBBY_GRACE_SECONDS = 15;
const IDLE_ROOM_MINUTES = 10;
// Chat limits from the room:send-chat handler in gateway.ts
const CHAT_LIMITS = { maxChars: 150, burst: 5, windowSeconds: 5 };

export const roleName = (role: GameRole) => DEFAULT_ROLE_CONFIGS[role].name;
export const rolePoints = (role: GameRole) => DEFAULT_ROLE_CONFIGS[role].points;
export const ALL_ROLES = ROLES_BY_PLAYER_COUNT[7];
export const rolesForCount = (count: 5 | 6 | 7) => ROLES_BY_PLAYER_COUNT[count];
/** @deprecated Only the Raja reveals now; the rest are found in the chain hunt. */
export const royalsForCount = (_count: 5 | 6 | 7): GameRole[] => ["RAJA"];

// ---------------------------------------------------------------------------
// The chapters
// ---------------------------------------------------------------------------

export const CODEX_CHAPTERS: CodexChapter[] = [
  {
    id: "introduction",
    number: 1,
    title: "The Royal Introduction",
    icon: "crown",
    category: "introduction",
    intro:
      "Welcome, noble guest, to the royal library. This Codex records the laws of Raja Rani, the paper-chit game of South Indian households, now played live in an online royal court. Every law of play written here is a law the court itself enforces.",
    left: [
      {
        type: "paragraph",
        heading: "Of Chits and Courts",
        text: "On rainy afternoons and festival evenings, cousins and friends once folded slips of paper into chits, shook them between their palms and drew a secret royal title each. The online court keeps that ritual: before every round the chits are shaken in a brass bowl, the Kulukkal, and every player draws one in secret.",
      },
    ],
    right: [
      {
        type: "list",
        heading: "How to Read This Codex",
        items: [
          "Chapters 02 to 08 hold the laws of play: the goal, the seats, the characters, the order of turns, the restrictions and the scoring.",
          "Chapter 09 holds the Royal Regulations: how players conduct themselves in a shared multiplayer court.",
          "Open the Table of Contents to travel to any chapter at once.",
          "Use the bookmark ribbon to keep your place. The Codex opens at your bookmark when you return.",
          "The final page holds the Player's Royal Oath.",
        ],
      },
    ],
  },
  {
    id: "objective",
    number: 2,
    title: "Objective of the Game",
    icon: "target",
    category: "gameplay",
    intro:
      "Hold the highest score in the court when the match ends. The Raja reveals himself, then each title hunts the next one down the hierarchy until the Chor (Thief) is caught.",
    left: [
      {
        type: "paragraph",
        heading: "The Heart of the Game",
        text: "Every player holds a secret title worth points. The Raja reveals himself and must find the Rani. Find her and the Raja's points are locked in, and the Rani hunts the next title. Name the wrong player and your chits are swapped: they become the hunter and you go back into hiding with their chit.",
      },
    ],
    right: [
      {
        type: "steps",
        heading: "How a Champion Is Crowned",
        items: [
          "Each round, every player secretly holds one royal chit.",
          "When the Chor is caught, every player earns the points of the chit they hold at that moment.",
          "A wrong guess can cost you your chit: guess carefully to keep a high title.",
          "The Chor earns nothing.",
          "Scores carry over from round to round.",
          `The match ends when any player reaches the target score (${targetScore} by default) or the last round (${defaultRounds} by default) is complete.`,
          "The player with the highest total is crowned champion of the court.",
        ],
      },
    ],
  },
  {
    id: "seats",
    number: 3,
    title: "The Seven Royal Seats",
    icon: "seats",
    category: "gameplay",
    intro:
      "A court seats five, six or seven players. Every seat receives exactly one chit, and every chit carries a royal title and the points it is worth.",
    left: [{ type: "roles", heading: "The Titles of the Court" }],
    right: [
      {
        type: "list",
        heading: "Which Titles Are in Play",
        items: [
          `Five players: ${rolesForCount(5).map(roleName).join(", ")}.`,
          `Six players: the Senapathi (Commander) joins the court.`,
          `Seven players: the Senapathi and the Prince (Ilavarasan) both join.`,
          "Chits are dealt at random each round, so a player may hold a different title every round.",
          "The Mantri and the Chor (Thief) are always in play.",
        ],
      },
      {
        type: "paragraph",
        heading: "Seating Arrangement",
        text: "The court does not yet fix a seating order. Players appear at the table in the order they joined the room. Describe the official seating arrangement here.",
        draft: true,
      },
    ],
  },
  {
    id: "characters",
    number: 4,
    title: "Characters of the Kingdom",
    icon: "crown",
    category: "gameplay",
    intro:
      "Seven characters live inside the chits. Learn their faces and their fortunes, for you may be any one of them when the paper unfolds.",
    left: [
      {
        type: "characters",
        cast: [
          { role: "RAJA", text: "The only one who reveals himself. He opens the hunt by seeking the Rani." },
          { role: "RANI", text: "Hides until the Raja finds her, then hunts the next title down." },
          { role: "PRINCE", text: "The crown heir. He joins only courts of seven." },
          { role: "MANTRI", text: "The minister who trusts nobody. In play in every court." },
        ],
      },
    ],
    right: [
      {
        type: "characters",
        cast: [
          { role: "SENAPATHI", text: "The commander. He joins courts of six and seven." },
          { role: "SIPAHI", text: "The nervous soldier, last of the hunters. He must find the Chor." },
          { role: "CHOR", text: "The thief everyone is after. Caught last, and worth nothing." },
        ],
      },
    ],
  },
  {
    id: "beginning",
    number: 5,
    title: "Beginning the Game",
    icon: "bowl",
    category: "gameplay",
    intro:
      "Every match begins in a room. A host creates the room and invites the court by sharing its room code.",
    left: [
      {
        type: "paragraph",
        heading: "The Kulukkal",
        text: `Before every round the chits are gathered into the brass bowl and shaken for about ${kulukkalSeconds} seconds. Then each player receives one chit that only they can see.`,
      },
    ],
    right: [
      {
        type: "steps",
        heading: "Opening the Court",
        items: [
          `The host creates a room and chooses its size (${ROOM_LIMITS.minPlayers} to ${ROOM_LIMITS.maxPlayers} players), whether it is public or private, the target score (${ROOM_LIMITS.minTarget} to ${ROOM_LIMITS.maxTarget}) and the number of rounds (${ROOM_LIMITS.minRounds} to ${ROOM_LIMITS.maxRounds}).`,
          "Other players join with the room code. A full room, or one whose match has begun, cannot be joined.",
          "Every player except the host marks themselves Ready.",
          "When every seat is filled and every player is ready, the host alone may start the match.",
          "All scores begin at zero, and Round 1 opens with the Kulukkal.",
        ],
      },
    ],
  },
  {
    id: "order-of-play",
    number: 6,
    title: "Order of Play",
    icon: "chain",
    category: "gameplay",
    intro:
      "The Raja reveals himself, then the round becomes a chain hunt down the hierarchy, one title at a time.",
    left: [
      {
        type: "chain",
        heading: "The Order of the Round",
        playerCount: 7,
        note: "With five or six players the Prince is absent, so the Rani hunts the Mantri. With five, the Senapathi is absent too.",
      },
    ],
    right: [
      {
        type: "steps",
        heading: "The Turn Sequence",
        items: [
          "The Raja reveals himself and must find the Rani among the hidden players.",
          "Right guess: the Raja's points are locked in. The Rani is revealed and must find the next title (the Prince, or the Mantri in smaller courts).",
          "Wrong guess: the two chits are swapped. The named player now holds the hunter's chit, is revealed, and must find the same title. The old hunter goes back into hiding with the named player's chit.",
          "A player who just took a swapped chit is marked: they cannot hold the title being hunted.",
          "The chain continues down the hierarchy. When only one hidden chit is left, it is found at once.",
          "When the Chor is caught the round ends, and every chit is shown with the round's points.",
          "After a short review, the next round begins with a fresh Kulukkal.",
        ],
      },
    ],
  },
  {
    id: "restrictions",
    number: 7,
    title: "Rules and Restrictions",
    icon: "scales",
    category: "gameplay",
    intro:
      "These laws are kept by the court itself. No player can break them, however cunning.",
    left: [
      {
        type: "list",
        heading: "Permitted",
        tone: "allowed",
        items: [
          "Act on your own turn: reveal yourself if you are the Raja, or name a player when you are the hunter.",
          "As the hunter, name any player whose title is still hidden.",
          "Speak with the court in the room chat at any time.",
          "Step away and return. During a match your seat is kept for you.",
        ],
      },
    ],
    right: [
      {
        type: "list",
        heading: "Forbidden and Enforced",
        tone: "forbidden",
        items: [
          "Only the current hunter may name a player, one name per turn.",
          "The hunter may not name a revealed or locked-in player, or themselves.",
          "You may not act when it is not your turn.",
          `Each turn lasts ${turnSeconds} seconds. When time runs out the court acts for you: the Raja is revealed, or a random hidden player is named for the hunter.`,
          "Your chit is secret. Others see your title only once it is confirmed or the round ends.",
          `Chat messages are limited to ${CHAT_LIMITS.maxChars} characters, and to ${CHAT_LIMITS.burst} messages in ${CHAT_LIMITS.windowSeconds} seconds.`,
        ],
      },
    ],
  },
  {
    id: "points",
    number: 8,
    title: "Points and Victory",
    icon: "trophy",
    category: "gameplay",
    intro:
      "Every player is paid the points of the chit they hold when the Chor is caught. Wrong guesses move chits, so they move points too.",
    left: [{ type: "scoring", heading: "The Royal Treasury" }],
    right: [
      {
        type: "list",
        heading: "Laws of the Treasury",
        items: [
          `When the Raja finds the Rani, the Raja's ${pts("RAJA")} are locked in. Each title that finds the next one locks in its own points the same way.`,
          "A wrong guess swaps the hunter's chit with the named player's, so the named player now stands to earn the hunter's points.",
          `The Chor earns ${pts("CHOR")}.`,
          "Points won in a round are added to each player's match score.",
          "The match ends after a round in which any player reaches the room's target score, or after the final round.",
          "The highest total wins. If the top score is tied, the court crowns the tied player who joined the room first.",
          "When the match is over, the host may call a rematch: the room returns to the lobby and every score resets.",
        ],
      },
    ],
  },
  {
    id: "regulations",
    number: 9,
    title: "Royal Regulations",
    icon: "scroll",
    category: "conduct",
    intro:
      "These regulations govern how players conduct themselves in a shared court, apart from the laws of play.",
    left: [
      {
        type: "list",
        heading: "Room Regulations",
        items: [
          "The host leads the room. If the host leaves, the next player in the room inherits the host's seat.",
          `If you lose connection in the lobby, your seat is held for ${LOBBY_GRACE_SECONDS} seconds.`,
          "During a match your seat is kept. While you are away, the court plays your turns when your timer runs out.",
          `A room with nobody connected is closed after ${IDLE_ROOM_MINUTES} minutes.`,
        ],
      },
    ],
    right: [
      {
        type: "list",
        heading: "Fair Play and Conduct",
        items: [
          { text: "Keep your chit secret. Do not reveal it through outside chat, voice calls or screen sharing.", draft: true },
          { text: "Play with one account per person. Do not seat a second account in the same court.", draft: true },
          { text: "Be courteous in the court chat: no abuse, harassment, hate speech or spam.", draft: true },
          { text: "Do not leave matches on purpose to spoil the game for others.", draft: true },
          { text: "Report misconduct to the game's administrators. Add the reporting address or process here.", draft: true },
        ],
      },
    ],
  },
];

export const CODEX_OATH: CodexOath = {
  id: "oath",
  title: "The Player's Royal Oath",
  message:
    "By the light of the royal lamps, every player who takes a seat in the court is expected to know and honour the laws written in this Codex.",
  pledges: [
    "I shall act only on my own turn and accept the verdict of the court.",
    "I shall keep my chit secret until the court reveals it.",
    "I shall treat every player at the table with the courtesy owed to royalty.",
  ],
  checkboxLabel: "I have read and understood the rules and regulations.",
  buttonLabel: "I Understand – Enter the Royal Court",
};

/** Total leaves in the book: one per chapter plus the oath. */
export const CODEX_PAGE_COUNT = CODEX_CHAPTERS.length + 1;
