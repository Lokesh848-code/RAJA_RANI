import { Cinzel, Cinzel_Decorative, DM_Sans, EB_Garamond, Lora } from "next/font/google";

// Self-hosted by Next at build time; exposed as CSS variables on the Darbar root.
export const cinzelDecorative = Cinzel_Decorative({
  subsets: ["latin"],
  weight: ["700", "900"],
  variable: "--font-cinzel-decorative",
  display: "swap",
});

export const cinzel = Cinzel({
  subsets: ["latin"],
  variable: "--font-cinzel",
  display: "swap",
});

// Variable weight on purpose: for fixed weights Google may answer with file
// addresses that Next 14 could not read, which failed a clean build.
export const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  fallback: ["Georgia", "serif"],
  display: "swap",
});

export const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  fallback: ["system-ui", "sans-serif"],
  display: "swap",
});

/** The Codex's book hand. */
export const garamond = EB_Garamond({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-garamond",
  fallback: ["Georgia", "serif"],
  display: "swap",
});

export const darbarFontVars = [cinzelDecorative, cinzel, lora, dmSans].map((f) => f.variable).join(" ");
/** Every family, set once on <html>. */
export const siteFontVars = `${darbarFontVars} ${garamond.variable}`;
