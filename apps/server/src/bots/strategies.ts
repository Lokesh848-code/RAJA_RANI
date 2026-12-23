import type { BotDifficulty } from "@raja-rani/shared";
import type { RoundTells } from "../game/GameEngine";
import { clearedSuspects, hiddenSuspects, type BotObservation } from "./observation";

export type Rng = () => number;

/** Words a player uses to protest their innocence at the table. */
export const DENIAL_RE =
  /\b(not me|innocent|wasn'?t me|it isn'?t me|trust me|i swear|not the (chor|thief|rani|prince|mantri|senapathi|sipahi)|i'?m no (chor|thief)|i am no (chor|thief)|i'?m (just )?(a |the )?(humble )?(sipahi|senapathi|soldier|commander|guard)|i am (just )?(a |the )?(humble )?(sipahi|senapathi|soldier|commander|guard))\b/i;

export function readTell(message: string): RoundTells {
  return { spoke: true, denied: DENIAL_RE.test(message) };
}

// ---------------------------------------------------------------------------
// The seeker's deduction
// ---------------------------------------------------------------------------

/**
 * Probability-weighted belief that each hidden player holds the hunted chit,
 * from public signals only.
 *  - EASY:   skips players who took a swapped chit (they cannot hold the target),
 *            but reads nothing at the table: everyone else is equally likely.
 *  - MEDIUM: also reads loud protests of innocence as nerves.
 *  - HARD:   remembers swaps, and learns hunt by hunt how each player (and the court
 *            as a whole) really talks while holding the hunted chit.
 */
export function suspicionWeights(obs: BotObservation): Record<string, number> {
  const suspects = hiddenSuspects(obs);
  const cleared = clearedSuspects(obs);
  const remembered = suspects.some((id) => !cleared.has(id));
  const weights: Record<string, number> = {};
  for (const id of suspects) {
    if (remembered && cleared.has(id)) continue;
    const t = obs.tells[id] ?? { spoke: false, denied: false };
    if (obs.difficulty === "EASY") weights[id] = 1;
    else if (obs.difficulty === "MEDIUM") weights[id] = (t.denied ? 1.8 : 1) * (t.spoke ? 1.2 : 1);
    else weights[id] = learnedLikelihood(obs, id, t);
  }
  return weights;
}

/**
 * Likelihood ratio P(talk | holds the hunted chit) / P(talk | does not) for this
 * player's talk in the current hunt, from Laplace-smoothed counts over finished
 * hunts. A player's own record is blended with the whole court's, so a newcomer
 * is read by the court's habits.
 */
function learnedLikelihood(obs: BotObservation, playerId: string, today: RoundTells): number {
  // c[feature][bucket] = [times feature shown, hunts observed]
  const tally = (onlyPlayer?: string) => {
    const c = { spoke: { held: [0, 0], other: [0, 0] }, denied: { held: [0, 0], other: [0, 0] } };
    for (const h of obs.history) {
      for (const id of h.candidates) {
        if (onlyPlayer && id !== onlyPlayer) continue;
        if (id === obs.selfId) continue; // our own talk teaches us nothing about others
        const t = h.tells[id] ?? { spoke: false, denied: false };
        const bucket = id === h.holderId ? "held" : "other";
        for (const f of ["spoke", "denied"] as const) {
          c[f][bucket][1] += 1;
          if (t[f]) c[f][bucket][0] += 1;
        }
      }
    }
    return c;
  };
  const court = tally();
  const mine = tally(playerId);

  const rate = (f: "spoke" | "denied", bucket: "held" | "other") => {
    const [cs, cn] = court[f][bucket];
    const courtRate = (cs + 1) / (cn + 2);
    const [ms, mn] = mine[f][bucket];
    const k = 3; // how many hunts the court's habit is worth against the player's own
    return (ms + k * courtRate) / (mn + k);
  };

  let ratio = 1;
  for (const f of ["spoke", "denied"] as const) {
    const ph = rate(f, "held");
    const po = rate(f, "other");
    ratio *= today[f] ? ph / po : (1 - ph) / (1 - po);
  }
  return ratio;
}

/** The seeker's pick. HARD takes the most likely; MEDIUM samples by weight; EASY picks at random. */
export function chooseSuspect(obs: BotObservation, rng: Rng = Math.random): string | undefined {
  const weights = suspicionWeights(obs);
  const ids = Object.keys(weights);
  if (ids.length === 0) return undefined;

  if (obs.difficulty === "HARD") {
    let best = -Infinity;
    let pick: string[] = [];
    for (const id of ids) {
      const w = weights[id];
      if (w > best + 1e-9) {
        best = w;
        pick = [id];
      } else if (Math.abs(w - best) <= 1e-9) pick.push(id);
    }
    return pick[Math.floor(rng() * pick.length)];
  }

  const total = ids.reduce((sum, id) => sum + weights[id], 0);
  let r = rng() * total;
  for (const id of ids) {
    r -= weights[id];
    if (r <= 0) return id;
  }
  return ids[ids.length - 1];
}

// ---------------------------------------------------------------------------
// Table talk while hidden
// ---------------------------------------------------------------------------

/**
 * How a hidden bot talks while a seeker deliberates. EASY bots give the hunted
 * chit away by protesting too much; MEDIUM bots less so; HARD bots talk the same
 * way whatever chit they hold, so their talk carries no tell.
 */
const TALK: Record<BotDifficulty, { held: [number, number]; other: [number, number] }> = {
  // [chance to speak, chance a spoken line is a protest of innocence]
  EASY: { held: [0.9, 0.85], other: [0.3, 0.2] },
  MEDIUM: { held: [0.6, 0.6], other: [0.4, 0.35] },
  HARD: { held: [0.45, 0.45], other: [0.45, 0.45] },
};

export function decideTableTalk(
  difficulty: BotDifficulty,
  holdsTarget: boolean,
  rng: Rng = Math.random
): "deny" | "banter" | null {
  const [speak, deny] = TALK[difficulty][holdsTarget ? "held" : "other"];
  if (rng() >= speak) return null;
  return rng() < deny ? "deny" : "banter";
}
