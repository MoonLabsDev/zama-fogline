import Link from "next/link";
import { CookieSettingsButton } from "@/components/CookieSettingsButton";
import { MOON_LABS_URL, REPO_URL, SEPOLIA_FAUCET_URL } from "@/lib/links";

export const DISCLAIMER = "This project is not audited, endorsed or operated by Zama. Use at your own risk.";

export const COPYRIGHT = "© 2026 Moon Labs UG (haftungsbeschränkt) · Göttingen";

const link = "hover:text-amber-200";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-amber-300/15 bg-slate-950/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-slate-400 md:flex-row md:items-center md:justify-between">
        <p>
          Built by{" "}
          <a href={MOON_LABS_URL} className="text-amber-200 hover:underline" target="_blank" rel="noopener">
            Moon Labs
          </a>{" "}
          · smart contracts, web3 games and confidential onchain apps
        </p>
        <nav aria-label="Legal and links" className="flex flex-wrap gap-x-4 gap-y-1">
          <a href={SEPOLIA_FAUCET_URL} className={link} target="_blank" rel="noopener">
            Sepolia faucet
          </a>
          <a href={REPO_URL} className={link} target="_blank" rel="noopener">
            Source code
          </a>
          <Link href="/imprint" className={link}>
            Impressum
          </Link>
          <Link href="/privacy" className={link}>
            Datenschutz
          </Link>
          <CookieSettingsButton className={link} />
        </nav>
      </div>
      <p className="mx-auto max-w-6xl px-4 pb-2 text-xs text-slate-400">{DISCLAIMER}</p>
      <p className="mx-auto max-w-6xl px-4 pb-6 text-xs text-slate-500">{COPYRIGHT}</p>
    </footer>
  );
}
