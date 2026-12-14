"use client";

import {
  BarChart3,
  Building2,
  ChefHat,
  Crown,
  Flame,
  LogOut,
  QrCode,
  Receipt,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  canAccessPainelRoute,
  canEditRestaurantProfile,
  getDefaultRouteForRole,
} from "@/lib/rbac";
import { createClient } from "@/lib/supabase/client";
import type { PlanoComandax, RoleEquipe } from "@/types/database.types";

interface PainelNavbarProps {
  restauranteNome: string;
  userEmail: string | null;
  plano: PlanoComandax;
  role: RoleEquipe;
  isMaster: boolean;
  isAuthenticated: boolean;
}

const NAV_LINKS: Array<{
  href: string;
  label: string;
  icon: typeof BarChart3;
}> = [
  {
    href: "/painel/dashboard",
    label: "Dashboard",
    icon: BarChart3,
  },
  {
    href: "/painel/salao",
    label: "Salão",
    icon: ChefHat,
  },
  {
    href: "/painel/cozinha",
    label: "Cozinha",
    icon: Flame,
  },
  {
    href: "/painel/caixa",
    label: "Caixa",
    icon: Receipt,
  },
  {
    href: "/painel/admin/cardapio",
    label: "Cardápio",
    icon: UtensilsCrossed,
  },
  {
    href: "/painel/admin/mesas",
    label: "Mesas & QR",
    icon: QrCode,
  },
  {
    href: "/painel/admin/equipe",
    label: "Equipe & Planos",
    icon: ShieldCheck,
  },
];

export function PainelNavbar({
  restauranteNome,
  userEmail,
  plano,
  role,
  isMaster,
  isAuthenticated,
}: PainelNavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const efetivoMestre = isMaster || canEditRestaurantProfile(userEmail);
  const visibleLinks = NAV_LINKS.filter((item) =>
    canAccessPainelRoute(item.href, role, efetivoMestre ? userEmail : null)
  );
  const homeHref = getDefaultRouteForRole(
    role,
    efetivoMestre ? userEmail : null
  );

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } finally {
      router.push("/login");
      router.refresh();
    }
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800 bg-[#090E1A]/95 backdrop-blur-md print:hidden">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Esquerda: Logo + ComandaX + Nome do Restaurante */}
        <Link
          href={homeHref}
          className="flex min-w-0 items-center gap-2.5"
        >
          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-[#111827] p-0.5">
            <Image
              src="/Logo.jpeg"
              alt="Logo ComandaX"
              fill
              sizes="36px"
              className="object-contain"
              priority
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight tracking-tight text-white">
              ComandaX
            </p>
            <p className="max-w-[160px] truncate text-[11px] font-medium text-cyan-400 sm:max-w-[220px]">
              {restauranteNome}
            </p>
          </div>
        </Link>

        {/* Centro: Navegação Rápida RBAC */}
        <nav
          aria-label="Navegação do Painel ComandaX"
          className="order-3 flex w-full items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar lg:order-2 lg:w-auto lg:pb-0"
        >
          {visibleLinks.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  active
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-800/90 bg-[#111827] text-slate-300 hover:border-slate-700 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </Link>
            );
          })}

          {efetivoMestre ? (
            <Link
              href="/painel/perfil-restaurante"
              className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                pathname.startsWith("/painel/perfil-restaurante")
                  ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-300 hover:border-amber-400/60"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Editar Perfil</span>
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200">
                Mestre
              </span>
            </Link>
          ) : null}
        </nav>

        {/* Direita: Badge Plano/Master + Botão Sair Fixo */}
        <div className="order-2 flex shrink-0 items-center gap-2 lg:order-3">
          {isMaster ? (
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-cyan-500/15 to-amber-500/15 px-3 py-1 text-[11px] font-semibold tracking-wider text-emerald-300 sm:inline-flex">
              <Crown className="h-3.5 w-3.5 text-amber-400" />
              <span>CONTA MESTRE • ENTERPRISE AI</span>
            </span>
          ) : isAuthenticated ? (
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-[#111827] px-3 py-1 text-[11px] font-medium text-slate-300 sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="max-w-[140px] truncate">
                {userEmail || role.toUpperCase()}
              </span>
              <span className="text-cyan-400">• {plano.toUpperCase()}</span>
            </span>
          ) : null}

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            aria-label="Sair do painel"
            className="flex items-center gap-1.5 rounded-xl border border-red-800/50 bg-red-950/40 px-3 py-1.5 text-xs font-semibold text-red-300 transition-colors hover:bg-red-900/60 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{signingOut ? "Saindo..." : "Sair"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
