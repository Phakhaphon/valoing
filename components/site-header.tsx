"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { signOut } from "@/app/auth/actions";
import { BrandMark } from "@/components/brand-mark";

const navigationItems = [
  { href: "/", label: "Party Center" },
  { href: "/matches/history", label: "Match History" },
  { href: "/safety", label: "ความปลอดภัย" },
] as const;

export function SiteHeader({
  trailing,
  showNavigation = true,
}: {
  trailing?: ReactNode;
  showNavigation?: boolean;
}) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-background/80 shadow-[0_8px_32px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl">
      <div className="mx-auto flex min-h-16 w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <BrandMark />
        {showNavigation ? (
          <>
            <nav aria-label="หลัก" className="order-3 flex w-full items-center gap-1 overflow-x-auto sm:order-2 sm:w-auto">
              {navigationItems.map(({ href, label }) => {
                const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                      active
                        ? "bg-white/[0.08] text-foreground"
                        : "text-muted hover:bg-white/[0.05] hover:text-foreground"
                    }`}
                    href={href}
                    key={href}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
            <div className="order-2 flex min-w-0 flex-wrap items-center justify-end gap-2 sm:order-3">
              {trailing}
              <form action={signOut}>
                <button className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-muted transition-colors hover:border-accent/40 hover:text-foreground sm:text-sm" type="submit">
                  ออกจากระบบ
                </button>
              </form>
            </div>
          </>
        ) : trailing ? <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">{trailing}</div> : null}
      </div>
      <div aria-hidden="true" className="h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" />
    </header>
  );
}
