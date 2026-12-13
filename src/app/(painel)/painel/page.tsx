import {
  Activity,
  BarChart3,
  ChefHat,
  QrCode,
  Receipt,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";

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
    label: "Frente de Caixa",
    value: "Baixa Presencial",
    accent: "text-amber-400",
    icon: Receipt,
    href: "/painel/caixa",
  },
] as const;

export default function PainelPage() {
  return (
    <main className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-cyan-400">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            ComandaX — Painel Multi-Tenant
          </span>
          <h1 className="text-2xl font-semibold text-white">
            Central Operacional &amp; Administrativa
          </h1>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULOS.map(({ label, value, accent, icon: Icon, href }) => (
          <Link
            key={label}
            href={href}
            className="rounded-2xl border border-slate-800 bg-[#111827] p-5 transition-colors hover:border-emerald-500/50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{label}</span>
              <Icon className={`h-4 w-4 ${accent}`} />
            </div>
            <p className="mt-3 text-lg font-semibold text-white">{value}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}
