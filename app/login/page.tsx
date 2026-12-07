import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { SiteHeader } from "@/components/site-header";
import { Alert } from "@/components/ui/alert";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "เข้าสู่ระบบ",
};

type LoginSearchParams = Promise<{ confirmation?: string | string[] }>;

function LoginPageContent({ confirmationExpired = false }: { confirmationExpired?: boolean }) {
  return (
    <>
      <SiteHeader showNavigation={false} />
      <main className="mx-auto grid w-full max-w-7xl items-center gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[1fr_0.8fr] lg:gap-16" id="main">
        <aside className="relative hidden min-h-[32rem] flex-col justify-center overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-surface via-surface to-[#1b1017] p-10 lg:flex">
          <div aria-hidden="true" className="absolute -right-20 -top-20 size-80 rounded-full bg-accent/10 blur-3xl" />
          <div className="relative">
            <p className="text-xs font-bold tracking-[0.2em] text-accent">FIND YOUR FIVE</p>
            <h1 className="mt-5 max-w-lg text-5xl font-black leading-[1.08] tracking-tight">
              เกมที่ดี
              <span className="mt-1 block bg-gradient-to-r from-accent to-[#ffb19b] bg-clip-text text-transparent">เริ่มจากทีมที่ใช่</span>
            </h1>
            <p className="mt-5 max-w-md text-base leading-7 text-muted">
              สร้างโปรไฟล์ หาเพื่อนที่เล่นเข้ากัน และเติบโตไปด้วยกันในชุมชน VALORANT
            </p>
            <div className="mt-10 grid gap-3">
              {[
                ["01", "รู้จักสไตล์ผู้เล่น", "Rank · KDA · Role"],
                ["02", "สร้างทีมของคุณ", "Party · Smart Matching"],
                ["03", "เล่นอย่างมั่นใจ", "Feedback · Player Safety"],
              ].map(([number, title, detail]) => (
                <div className="flex items-center gap-4 rounded-xl border border-white/[0.07] bg-background/40 p-4" key={number}>
                  <span className="font-mono text-sm font-bold text-accent">{number}</span>
                  <span><span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs text-muted">{detail}</span></span>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <div className="mx-auto w-full max-w-lg">
          <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-surface to-background/90 p-5 shadow-[0_32px_90px_-50px_rgba(255,70,85,0.35)] sm:p-8">
            <div className="mb-6">
              <p className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent-soft/50 px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-accent">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" /> PLAYER ACCESS
              </p>
              <h1 className="mt-4 text-3xl font-black tracking-tight">เข้าสู่ FindFive</h1>
              <p className="mt-2 text-sm leading-6 text-muted">
                สมัครและเข้าสู่ระบบด้วยอีเมล · ยังไม่รองรับ Riot Sign On
              </p>
            </div>

            {confirmationExpired ? (
              <div className="mb-5">
                <Alert tone="warning">ลิงก์ยืนยันหมดอายุหรือถูกใช้แล้ว กรอกอีเมลด้านล่างเพื่อขอลิงก์ใหม่</Alert>
              </div>
            ) : null}

            {hasSupabaseEnv() ? (
              <AuthForm showResend={confirmationExpired} />
            ) : (
              <Alert tone="warning">ยังไม่ได้ตั้งค่า Supabase กรุณาตั้งค่า Project URL และ Publishable Key</Alert>
            )}
          </section>
          <p className="mt-4 text-center text-xs leading-5 text-muted">
            บัญชีผู้เล่นจัดการผ่าน Supabase Auth ของโปรเจกต์นี้
          </p>
        </div>
      </main>
    </>
  );
}

async function LoginPageWithQuery({ searchParams }: { searchParams: LoginSearchParams }) {
  const params = await searchParams;
  return <LoginPageContent confirmationExpired={params.confirmation === "expired"} />;
}

export default function LoginPage({ searchParams }: { searchParams: LoginSearchParams }) {
  return (
    <Suspense fallback={<LoginPageContent />}>
      <LoginPageWithQuery searchParams={searchParams} />
    </Suspense>
  );
}
