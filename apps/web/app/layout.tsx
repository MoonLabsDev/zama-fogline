import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fogline",
  description: "A tactics duel fought in encrypted fog.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="mx-auto flex max-w-5xl gap-4 px-4 pt-4 text-sm font-medium text-slate-300">
          <Link href="/" className="hover:text-white">
            Lobby
          </Link>
          <Link href="/leaderboard" className="hover:text-white">
            Leaderboard
          </Link>
        </nav>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
