import { Armchair, Crown, Feather, Link2, Scale, ScrollText, Soup, Target, Trophy, type LucideIcon } from "lucide-react";
import type { CodexIcon } from "@/data/royalCodex";

export const CODEX_ICONS: Record<CodexIcon, LucideIcon> = {
  crown: Crown,
  target: Target,
  seats: Armchair,
  bowl: Soup,
  chain: Link2,
  scales: Scale,
  trophy: Trophy,
  scroll: ScrollText,
  oath: Feather,
};

export function toRoman(n: number) {
  const map: [number, string][] = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [v, s] of map) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
