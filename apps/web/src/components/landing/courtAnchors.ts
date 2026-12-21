import type { GameRole } from "@raja-rani/shared";

/**
 * Where things sit in the courtyard artwork, as percentages of the stage.
 * `d` is the 16:9 desktop art (login-bg-desktop.webp, 1600x900) and `p` the
 * 9:16 portrait art (login-bg-mobile.webp, 900x1600). Every effect is placed
 * from these numbers, so it stays on its object at any screen size.
 */
export interface Anchor {
  d: [x: number, y: number];
  p: [x: number, y: number];
}

/** The stage keeps this point of the art at the same height of the screen (the throne). */
export const FOCAL_Y = { d: 0.31, p: 0.355 };

export const THRONE: Anchor = { d: [50, 31], p: [50, 35.5] };

/** Origin of the god-rays: just above the Raja and Rani, under the canopy. */
export const RAYS: Anchor = { d: [50, 22], p: [50, 30] };

/** The RAJA RANI title plaque on the dome: [left, top, width, height] in %. */
export const PLAQUE = {
  d: [40.3, 6.3, 19.6, 8.8] as const,
  p: [32.2, 16.1, 36.1, 5.4] as const,
};

/** The two brass incense urns flanking the throne (smoke rises from just above them). */
export const URNS: Anchor[] = [
  { d: [36.5, 34.5], p: [29.9, 35.4] },
  { d: [63.5, 34.5], p: [69.9, 35.4] },
];

/** Fire lamps: stair braziers, wall lamps, and the small lamp on the minister's desk. */
export const LAMPS: (Anchor & { size: number })[] = [
  { d: [19.1, 67.4], p: [3.9, 68.2], size: 1 },
  { d: [33.1, 67.2], p: [25.3, 67.2], size: 1 },
  { d: [44.7, 67.2], p: [43, 67.2], size: 1 },
  { d: [55.3, 67.2], p: [57.2, 67.2], size: 1 },
  { d: [66.8, 67.2], p: [73.9, 67.2], size: 1 },
  { d: [80.6, 67.4], p: [95.8, 68.2], size: 1 },
  { d: [23.1, 37.4], p: [18.7, 37.9], size: 0.8 },
  { d: [76.3, 37.4], p: [81.6, 37.9], size: 0.8 },
  { d: [55.3, 58.9], p: [60, 57.8], size: 0.65 },
];

/** Banners that catch a passing glint. */
export const FLAGS: Anchor[] = [
  { d: [30.6, 37], p: [20.5, 41.3] },
  { d: [69.4, 37], p: [79.6, 41.3] },
  { d: [20.3, 58.6], p: [5.4, 61.3] },
  { d: [79.6, 58.6], p: [94.2, 61.3] },
];

/** Where the thief's feet stand: the left stair landing above the scholars, or between the guards on the portrait art (lower down, the button covers him). */
export const THIEF: Anchor = { d: [9.7, 72.8], p: [50, 73.6] };

/** The two upper chhatri domes (the sky haze drifts behind them). */
export const DOMES: Anchor[] = [
  { d: [17.7, 6.5], p: [9.4, 18.2] },
  { d: [82, 6.5], p: [90.6, 18.2] },
];

export interface Hotspot {
  id: string;
  title: string;
  roles: GameRole[];
  text: string;
  at: Anchor;
  /** Near the left edge of the desktop art: the card opens to the right instead of centred. */
  edge?: boolean;
}

/** Courtyard zones that explain the hierarchy when "Explore the court" is on. */
export const HOTSPOTS: Hotspot[] = [
  {
    id: "throne",
    title: "The Throne",
    roles: ["RAJA", "RANI"],
    text: "The Raja reveals himself first and must find the Rani. Find her, and his points are locked in.",
    at: { d: [50, 30], p: [50, 34.5] },
  },
  {
    id: "terrace",
    title: "The Upper Terrace",
    roles: ["PRINCE"],
    text: "The Crown Heir of the royal court. The Rani hunts him next in a full court of seven.",
    at: { d: [40.6, 44.5], p: [48.5, 46.6] },
  },
  {
    id: "desk",
    title: "The Minister's Desk",
    roles: ["MANTRI"],
    text: "The Mantri weighs every word. Name the wrong player and your chits are swapped.",
    at: { d: [43.1, 56.5], p: [38.3, 56.8] },
  },
  {
    id: "steps",
    title: "The Lower Steps",
    roles: ["SENAPATHI", "SIPAHI"],
    text: "The Senapathi commands and the Sipahi guards. Last of all, the Chor must be caught.",
    at: { d: [37.5, 66.4], p: [33, 66.5] },
  },
  {
    id: "shadows",
    title: "The Shadows",
    roles: ["CHOR"],
    text: "The Chor slips through the court with his loot. Stay hidden: he is the last one hunted.",
    at: { d: [9.7, 67.5], p: [50, 70.6] },
    edge: true,
  },
];

/** Inline CSS custom properties that place an element at an anchor (see .rr-at in landing.css). */
export const at = (a: Anchor) =>
  ({
    "--x": `${a.d[0]}%`,
    "--y": `${a.d[1]}%`,
    "--px": `${a.p[0]}%`,
    "--py": `${a.p[1]}%`,
  }) as React.CSSProperties;
