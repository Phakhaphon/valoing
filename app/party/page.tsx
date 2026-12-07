import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

export default function PartyAliasPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  return (
    <Suspense fallback={<main className="grid min-h-screen place-items-center" role="status">กำลังเปิด Party Center...</main>}>
      <PartyRedirect searchParams={searchParams} />
    </Suspense>
  );
}

async function PartyRedirect({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }): Promise<ReactNode> {
  const params = await searchParams;
  const code = Array.isArray(params.code) ? params.code[0] : params.code;
  redirect(code ? `/?code=${encodeURIComponent(code)}` : "/");
  return null;
}
