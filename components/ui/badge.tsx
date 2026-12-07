import type { ReactNode } from "react";

const tones = {
  neutral: "border-white/10 bg-white/[0.04] text-foreground",
  warning: "border-warning/40 bg-warning-soft text-warning",
  success: "border-success/40 bg-success-soft text-success",
} as const;

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <span className={`inline-flex min-h-7 items-center rounded-full border px-3 text-[11px] font-bold tracking-wide ${tones[tone]}`}>
      {children}
    </span>
  );
}
