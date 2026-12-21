import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Raja Rani Online",
    short_name: "Raja Rani",
    description: "The South Indian paper-chit game of hidden royals, played live with friends.",
    start_url: "/",
    display: "standalone",
    background_color: "#1f1008",
    theme_color: "#2e070a",
    icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }],
  };
}
