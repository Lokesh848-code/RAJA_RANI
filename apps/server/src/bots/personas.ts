import type { GameRole } from "@raja-rani/shared";
import type { Rng } from "./strategies";

/**
 * Built-in royal table talk. "deny" lines must read as protests of innocence
 * (they match DENIAL_RE) and "banter" lines must not, so a bot's talk is read
 * the same way as a human's.
 */
export const LINES = {
  deny: [
    "Not me, I swear on the Raja's crown!",
    "Innocent as temple marigolds, I promise.",
    "Trust me, you are looking at the wrong chit.",
    "It isn't me. Look further down the court.",
    "Not me! My chit is far humbler than that.",
  ],
  banter: [
    "Choose carefully. The court is watching.",
    "Such silence in the Darbar today...",
    "One wrong name and the chits change hands.",
    "The lamps flicker. Someone is nervous.",
    "Take your time, Your Highness.",
  ],
  reveal: {
    RAJA: ["Bow before your Raja!", "The crown is mine this round.", "Let the court begin!"],
  } as Partial<Record<GameRole, string[]>>,
  seekerThinking: [
    "Hmm... let me study your faces.",
    "One of you is hiding my next rank.",
    "I have my suspicions...",
  ],
  foundRight: ["As I foresaw!", "Found you! Step forward.", "No chit hides from me."],
  swapped: ["Bah! The chits slipped from my hands.", "A cunning one... well played.", "My eyes deceived me this time."],
  swappedIn: ["A crown falls into my lap!", "Ha! Now the hunt is mine.", "Fortune smiles on me."],
  chorCaught: ["Caught... this time.", "Fine, fine, take me away.", "I'll be back for the treasury!"],
  matchWon: ["The Seven Thrones bow to me!", "A glorious reign!", "Victory, as the stars foretold."],
} as const;

export function pick<T>(list: readonly T[], rng: Rng = Math.random): T {
  return list[Math.floor(rng() * list.length)];
}
