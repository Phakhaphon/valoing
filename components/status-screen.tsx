import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";

export function StatusScreen({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10" id="main">
      <section className="w-full max-w-lg rounded-xl border border-line bg-surface p-6 sm:p-8">
        <BrandMark />
        <p className="mt-8 text-sm font-medium text-accent">{eyebrow}</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        <div className="mt-3 text-sm leading-6 text-muted">{children}</div>
      </section>
    </main>
  );
}
