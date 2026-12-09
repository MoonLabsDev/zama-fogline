"use client";

import type { ReactNode } from "react";
import { openCookieSettings } from "@/lib/consent";

export function CookieSettingsButton({ className, children = "Cookie settings" }: { className?: string; children?: ReactNode }) {
  return (
    <button type="button" className={className} onClick={openCookieSettings}>
      {children}
    </button>
  );
}
