import type { ReactNode } from "react";

const tones = {
  danger: "border-danger/40 bg-danger-soft text-danger",
  success: "border-success/40 bg-success-soft text-success",
  warning: "border-warning/40 bg-warning-soft text-warning",
  info: "border-line bg-background text-foreground",
} as const;

export function Alert({
  tone = "info",
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  const role = tone === "danger" || tone === "warning" ? "alert" : "status";

  return (
    <p className={`rounded-xl border px-4 py-3 text-sm leading-6 shadow-[inset_0_1px_rgba(255,255,255,0.03)] ${tones[tone]}`} role={role}>
      {children}
    </p>
  );
}
