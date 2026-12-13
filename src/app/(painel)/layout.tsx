import { Crown } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { isMasterAccount } from "@/lib/auth/master";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function MasterAccountBadge() {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return null;
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!isMasterAccount(user?.email)) {
      return null;
    }

    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-cyan-500/15 to-amber-500/15 px-3 py-1 text-[11px] font-semibold tracking-wider text-emerald-300 shadow-xs">
        <Crown className="h-3.5 w-3.5 text-amber-400" />
        <span>CONTA MESTRE • ENTERPRISE AI</span>
      </span>
    );
  } catch {
    return null;
  }
}

export default function PainelLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#090E1A] text-slate-50">
      <div className="mx-auto max-w-7xl px-6 py-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4 print:hidden">
          <Link href="/painel/dashboard" className="flex items-center gap-2.5">
            <div className="relative h-8 w-8 overflow-hidden rounded-lg border border-slate-800 bg-[#111827] p-0.5">
              <Image
                src="/Logo.jpeg"
                alt="Logo ComandaX"
                fill
                sizes="32px"
                className="object-contain"
                priority
              />
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">
              ComandaX
            </span>
          </Link>

          <Suspense fallback={null}>
            <MasterAccountBadge />
          </Suspense>
        </div>

        {children}
      </div>
    </div>
  );
}
