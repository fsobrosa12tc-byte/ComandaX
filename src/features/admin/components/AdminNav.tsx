"use client";

import {
  BarChart3,
  ChefHat,
  QrCode,
  Receipt,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/painel/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/painel/admin/cardapio", label: "Cardápio", icon: UtensilsCrossed },
  { href: "/painel/admin/mesas", label: "Mesas & QR", icon: QrCode },
  { href: "/painel/admin/equipe", label: "Equipe & Planos", icon: ShieldCheck },
  { href: "/painel/salao", label: "Salão", icon: ChefHat },
  { href: "/painel/caixa", label: "Caixa", icon: Receipt },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navegação do Painel ComandaX"
      className="mb-6 flex flex-wrap items-center gap-2 border-b border-slate-800/90 pb-4 print:hidden"
    >
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              active
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                : "border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700 hover:text-white"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
