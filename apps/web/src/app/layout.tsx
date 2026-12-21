import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { CookieNotice } from "@/components/site/CookieNotice";
import { siteFontVars } from "@/components/darbar/fonts";

const description =
  "The South Indian paper-chit game of hidden royals, played live with 5 to 7 friends or AI players. Hunt the court, swap chits and claim the crown.";
const host = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);

export const metadata: Metadata = {
  metadataBase: new URL(host || "http://localhost:3000"),
  title: { default: "Raja Rani Online", template: "%s · Raja Rani Online" },
  description,
  openGraph: { type: "website", siteName: "Raja Rani Online", title: "Raja Rani Online", description },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#2e070a", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={siteFontVars}>
      <body className="antialiased">
        <AuthProvider>
          {children}
          <CookieNotice />
        </AuthProvider>
      </body>
    </html>
  );
}
