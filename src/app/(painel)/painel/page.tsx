import {
  Activity,
  BarChart3,
  Building2,
  ChefHat,
  Flame,
  QrCode,
  Receipt,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getAuthenticatedStaffContext } from "@/features/painel/data";
import {
  canAccessPainelRoute,
  canEditRestaurantProfile,
  getDefaultRouteForRole,
} from "@/lib/rbac";

const MODULOS = [
  {
    label: "Dashboard Executiva",
    value: "KPIs + IA",
    accent: "text-cyan-400",
    icon: BarChart3,
    href: "/painel/dashboard",
  },
  {
    label: "Gestão de Cardápio",
    value: "Pausa 1-Clique",
    accent: "text-emerald-400",
    icon: UtensilsCrossed,
    href: "/painel/admin/cardapio",
  },
  {
    label: "Mesas & QR Codes",
    value: "PDF em Lote",
    accent: "text-cyan-400",
    icon: QrCode,
    href: "/painel/admin/mesas",
  },
  {
    label: "Equipe (RBAC) & Planos",
    value: "Start / Pro / AI",
    accent: "text-amber-400",
    icon: ShieldCheck,
    href: "/painel/admin/equipe",
  },
  {
    label: "Painel do Garçom",
    value: "Salão Realtime",
    accent: "text-emerald-400",
    icon: ChefHat,
    href: "/painel/salao",
  },
  {
    label: "Cozinha & Produção",
    value: "Kanban & Impressão",
    accent: "text-amber-400",
    icon: Flame,
    href: "/painel/cozinha",
  },
  {
    label: "Frente de Caixa",
    value: "Baixa Presencial",
    accent: "text-amber-400",
    icon: Receipt,
    href: "/painel/caixa",
  },
  {
    label: "Editar Perfil (Mestre)",
    value: "Dados & Plano",
    accent: "text-amber-300",
    icon: Building2,
    href: "/painel/perfil-restaurante",
  },
] as const;

async function PainelCentralContent() {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) {
    redirect("/login?next=/painel");
  }

  if (!staff.isMaster && (staff.role === "garcom" || staff.role === "caixa")) {
    redirect(getDefaultRouteForRole(staff.role, staff.email));
  }

  const visiveis = MODULOS.filter((m) =>
    m.href === "/painel/perfil-restaurante"
      ? canEditRestaurantProfile(staff.email)
      : canAccessPainelRoute(m.href, staff.role, staff.email)
  );

  return (
    <main className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-cyan-400">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            {staff.restauranteNome} — Painel Multi-Tenant
          </span>
          <h1 className="text-2xl font-semibold text-white">
            Central Operacional &amp; Administrativa
          </h1>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visiveis.map(({ label, value, accent, icon: Icon, href }) => (
          <Link
            key={label}
            href={href}
            className="rounded-2xl border border-slate-800 bg-[#111827] p-5 transition-colors hover:border-emerald-500/50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{label}</span>
              <Icon className={`h-4 w-4 ${accent}`} />
            </div>
            <p className="mt-3 text-xl font-semibold text-white">{value}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}

export default function PainelPage() {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
          <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
          <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
        </div>
      }
    >
      <PainelCentralContent />
    </Suspense>
  );
}
