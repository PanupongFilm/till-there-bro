import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai_Looped, Srisakdi } from "next/font/google";
import { GAME_TAGLINE, GAME_TITLE } from "@/ui/copy";
import "./globals.css";

const body = IBM_Plex_Sans_Thai_Looped({
  variable: "--font-body-face",
  weight: ["400", "600"],
  subsets: ["thai", "latin"],
});

const haunt = Srisakdi({
  variable: "--font-haunt-face",
  weight: "700",
  subsets: ["thai", "latin"],
});

export const metadata: Metadata = {
  title: GAME_TITLE,
  description: GAME_TAGLINE,
  openGraph: { title: GAME_TITLE, description: GAME_TAGLINE },
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: "#071718",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${body.variable} ${haunt.variable}`}>
      <body>{children}</body>
    </html>
  );
}
