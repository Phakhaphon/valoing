const buttonBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold motion-safe:transition-all motion-safe:duration-200 disabled:cursor-not-allowed disabled:opacity-55";

const buttonVariants = {
  primary:
    "bg-gradient-to-r from-accent-strong to-accent text-white shadow-[0_10px_28px_-14px_rgba(255,70,85,0.8)] hover:shadow-[0_14px_34px_-14px_rgba(255,70,85,0.9)] motion-safe:hover:-translate-y-0.5",
  secondary:
    "border border-white/10 bg-white/[0.035] text-foreground backdrop-blur-sm hover:border-accent/40 hover:bg-white/[0.07]",
} as const;

export function buttonClass(variant: keyof typeof buttonVariants = "primary", extra = "") {
  return [buttonBase, buttonVariants[variant], extra].filter(Boolean).join(" ");
}

export const inputClass =
  "w-full min-h-11 rounded-xl border border-line bg-background/80 px-3 text-base text-foreground placeholder:text-muted motion-safe:transition-colors focus:border-accent/60 focus:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-60";
