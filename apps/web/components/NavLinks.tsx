"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Lobby", match: (p: string) => p === "/" || p.startsWith("/duel") },
  { href: "/battles", label: "Battles", match: (p: string) => p.startsWith("/battles") },
  { href: "/leaderboard", label: "Leaderboard", match: (p: string) => p.startsWith("/leaderboard") },
];

export function NavLinks() {
  const pathname = usePathname() ?? "/";
  return (
    <nav className="flex gap-1 text-sm font-medium">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 transition ${active ? "bg-amber-400/10 text-amber-300" : "text-slate-400 hover:text-slate-100"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
