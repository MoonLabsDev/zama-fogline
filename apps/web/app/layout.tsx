import type { Metadata } from "next";
import { IS_LOCAL } from "@/lib/chain";
import { Cinzel, Inter } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { ConnectButton } from "@/components/ConnectButton";
import { NavLinks } from "@/components/NavLinks";
import { Providers } from "./providers";
import "./globals.css";

const cinzel = Cinzel({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-cinzel" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Fogline",
  description: "A tactics duel fought in encrypted fog.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${cinzel.variable} ${inter.variable}`}>
      <body>
        <Providers>
          <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
              <Link href="/" className="flex items-center gap-2" aria-label="Fogline lobby">
                <LogoMark />
                <span className="font-display text-xl font-bold tracking-wide">Fogline</span>
              </Link>
              <NavLinks />
              <div className="ml-auto flex items-center gap-3">
                {IS_LOCAL ? (
                  <span
                    className="chip hidden border-amber-500/50 text-amber-200 sm:inline-flex"
                    title="Hardhat node with the FHEVM mock: no Zama, no real gas, nothing confidential"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden />
                    Local mock
                  </span>
                ) : (
                  <span className="chip hidden sm:inline-flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
                    Sepolia
                  </span>
                )}
                <ConnectButton />
              </div>
            </div>
          </header>
          {children}
        </Providers>
      </body>
    </html>
  );
}

function LogoMark() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
      <path d="M16 2 28 9v14L16 30 4 23V9z" fill="#0f172a" stroke="#f5b544" strokeWidth="1.5" />
      <path d="M8 13c3-2 5 2 8 0s5-2 8 0" fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
      <path d="M8 19c3-2 5 2 8 0s5-2 8 0" fill="none" stroke="#fb7185" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
