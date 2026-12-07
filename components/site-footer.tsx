import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-white/[0.08] py-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold tracking-wide">Find<span className="text-accent">Five</span></p>
          <p className="mt-1 text-xs text-muted">ชุมชนค้นหาเพื่อนร่วมทีม · ไม่ได้เป็นพันธมิตรกับ Riot Games</p>
        </div>
        <nav aria-label="ลิงก์ท้ายหน้า" className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-muted">
          <Link className="transition-colors hover:text-foreground" href="/">Party</Link>
          <Link className="transition-colors hover:text-foreground" href="/safety">ความปลอดภัย</Link>
        </nav>
      </div>
    </footer>
  );
}
