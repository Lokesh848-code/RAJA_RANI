import type { PublicPlayerInfo } from "@raja-rani/shared";

/**
 * Where everything sits inside the painted throne hall.
 * All coordinates are in "art units": 1700x956.25 for the landscape painting,
 * 956.25x1700 for the portrait one. The stage keeps the painting's proportions,
 * so these positions hold at every screen size.
 */
export type HallMode = "wide" | "tall";
export type SeatNo = 1 | 2 | 3 | 4 | 5 | 6 | 7;
interface SeatSpot {
  /** Middle of the lap, where the sitter meets the cushion. */
  x: number;
  y: number;
  /** Width of the seated sprite, in art units. */
  size: number;
  /** Name plate anchor. "above" plates grow upwards from it. */
  plate: { x: number; y: number; above?: boolean };
  /** The gold rosette on the table in front of this seat: chits land here. */
  rosette: { x: number; y: number };
}

export interface HallLayout {
  w: number;
  h: number;
  hall: string;
  table: string;
  front: string;
  /** Outline of the painted table top, used to match the 3D camera to it. */
  /** Painted flames that flicker: x, y and reach in art units. */
  lamps: [number, number, number][];
  tableTop: { cx: number; cy: number; rx: number; ry: number; fov: number };
  seats: Record<SeatNo, SeatSpot>;
}

const IMG = "/images/court";

export const HALL: Record<HallMode, HallLayout> = {
  wide: {
    w: 1700,
    h: 956.25,
    hall: `${IMG}/hall-desktop.webp`,
    table: `${IMG}/table-desktop.webp`,
    front: `${IMG}/front-desktop.webp`,
    lamps: [[513, 146, 120], [1187, 146, 120], [112, 420, 95], [1588, 420, 95], [689, 278, 80], [1011, 278, 80], [702, 330, 60], [998, 330, 60]],
    tableTop: { cx: 850, cy: 533, rx: 387, ry: 115, fov: 42.5 },
    seats: {
      1: { x: 850, y: 768, size: 196, plate: { x: 850, y: 796 }, rosette: { x: 850, y: 591 } },
      2: { x: 1272, y: 706, size: 172, plate: { x: 1492, y: 700 }, rosette: { x: 1067, y: 560 } },
      3: { x: 1328, y: 540, size: 172, plate: { x: 1372, y: 350, above: true }, rosette: { x: 1103, y: 497 } },
      4: { x: 1116, y: 464, size: 168, plate: { x: 1116, y: 286, above: true }, rosette: { x: 1006, y: 455 } },
      5: { x: 584, y: 464, size: 168, plate: { x: 584, y: 286, above: true }, rosette: { x: 694, y: 455 } },
      6: { x: 372, y: 540, size: 172, plate: { x: 328, y: 350, above: true }, rosette: { x: 597, y: 497 } },
      7: { x: 428, y: 706, size: 172, plate: { x: 208, y: 700 }, rosette: { x: 633, y: 560 } },
    },
  },
  tall: {
    w: 956.25,
    h: 1700,
    hall: `${IMG}/hall-mobile.webp`,
    table: `${IMG}/table-mobile.webp`,
    front: `${IMG}/front-mobile.webp`,
    lamps: [[198, 186, 130], [758, 186, 130], [112, 652, 85], [842, 652, 85], [276, 602, 70], [680, 602, 70]],
    tableTop: { cx: 478, cy: 940, rx: 274, ry: 141, fov: 46 },
    seats: {
      1: { x: 478, y: 1262, size: 214, plate: { x: 478, y: 1372 }, rosette: { x: 478, y: 1026 } },
      2: { x: 786, y: 1168, size: 176, plate: { x: 838, y: 1276 }, rosette: { x: 617, y: 994 } },
      3: { x: 842, y: 944, size: 172, plate: { x: 842, y: 932 }, rosette: { x: 640, y: 919 } },
      4: { x: 668, y: 822, size: 176, plate: { x: 676, y: 636, above: true }, rosette: { x: 597, y: 856 } },
      5: { x: 288, y: 822, size: 176, plate: { x: 280, y: 636, above: true }, rosette: { x: 359, y: 856 } },
      6: { x: 114, y: 944, size: 172, plate: { x: 114, y: 932 }, rosette: { x: 316, y: 919 } },
      7: { x: 170, y: 1168, size: 176, plate: { x: 118, y: 1276 }, rosette: { x: 338, y: 994 } },
    },
  },
};

/** Seats used for each court size, clockwise from the viewer's own sofa. */
const SEATS_FOR: Record<number, SeatNo[]> = {
  5: [1, 7, 5, 4, 2],
  6: [1, 7, 6, 5, 4, 2],
  7: [1, 7, 6, 5, 4, 3, 2],
};

export interface SeatedPlayer {
  /** The sofa in the painting, as this viewer sees it. */
  seat: SeatNo;
  /** The place round the table, the same for every viewer. */
  place: number;
  player: PublicPlayerInfo | null;
}

/** Everyone keeps their own place round the table; the viewer always sits at the near sofa. */
export function seatPlayers(players: PublicPlayerInfo[], size: number, myUserId?: string): SeatedPlayer[] {
  const count = Math.min(7, Math.max(5, size, players.length));
  const slots: (PublicPlayerInfo | null)[] = Array.from({ length: count }, () => null);
  players.forEach((p, i) => (slots[p.seat ?? i] = p));
  const mine = Math.max(0, slots.findIndex((p) => p?.userId === myUserId));
  return SEATS_FOR[count].map((seat, i) => {
    const place = (mine + i) % count;
    return { seat, place, player: slots[place] };
  });
}

/** Seated sprites are 600x720 with the lap resting on the bottom edge. */
export const SPRITE_RATIO = 720 / 600;

export const shortRole = (name: string) => name.split(" ")[0];
