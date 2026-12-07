import Link from "next/link";

export function BrandMark() {
  return (
    <Link className="group inline-flex shrink-0 items-center gap-2.5 rounded-md" href="/">
      <span aria-hidden="true" className="relative grid size-9 place-items-center overflow-hidden rounded-xl border border-accent/35 bg-gradient-to-br from-accent to-accent-strong shadow-[0_6px_24px_-10px_rgba(255,70,85,0.9)]">
        <svg className="size-5 transition-transform duration-200 group-hover:scale-110" fill="none" viewBox="0 0 24 24">
          <path d="M4.5 4.5h5.1l2.4 8.2 2.4-8.2h5.1l-5.8 15h-3.4l-5.8-15Z" fill="currentColor" />
        </svg>
      </span>
      <span className="grid leading-none">
        <span className="text-sm font-bold tracking-wide text-foreground">
          Find<span className="text-accent">Five</span>
        </span>
        <span className="mt-1 text-[9px] font-semibold tracking-[0.2em] text-muted">SQUAD FINDER</span>
      </span>
    </Link>
  );
}
