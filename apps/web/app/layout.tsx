import type { Metadata } from "next";
import { IS_LOCAL } from "@/lib/chain";
import { Cinzel, Inter } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { ConnectButton } from "@/components/ConnectButton";
import { CookieConsent } from "@/components/CookieConsent";
import { SiteFooter } from "@/components/SiteFooter";
import { TxOverlay } from "@/components/TxOverlay";
import { NavLinks } from "@/components/NavLinks";
import { Providers } from "./providers";
import "./globals.css";

const cinzel = Cinzel({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-cinzel" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

const DESCRIPTION =
  "Sealed deployment tactics on Zama FHEVM: both players place their army encrypted, the battle resolves onchain and anyone can verify it.";

export const metadata: Metadata = {
  metadataBase: new URL("https://fogline.moon-labs.io"),
  title: "Fogline",
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "Fogline", title: "Fogline · Sealed deployment tactics", description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: "Fogline · Sealed deployment tactics", description: DESCRIPTION },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${cinzel.variable} ${inter.variable}`}>
      <body>
        <Providers>
          <header className="sticky top-0 z-20 border-b border-amber-300/20 bg-slate-950/80 backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
              <Link href="/" className="flex items-center gap-2" aria-label="Fogline lobby">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/emblem.png" alt="" className="h-9 w-9 drop-shadow-[0_2px_4px_rgba(0,0,0,.6)]" />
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
          <SiteFooter />
          <CookieConsent />
          <TxOverlay />
        </Providers>
      </body>
    </html>
  );
}
