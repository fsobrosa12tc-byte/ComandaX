import { ShieldAlert } from "lucide-react";
import { Suspense } from "react";
import { DashboardShell } from "@/features/admin/components/DashboardShell";
import { loadDashboardData } from "@/features/admin/data";

interface DashboardPageProps {
  searchParams: Promise<{ period?: string; from?: string; to?: string }>;
}

async function DashboardContent({ searchParams }: DashboardPageProps) {
  const params = await searchParams;
  const data = await loadDashboardData(params);

  if (!data) {
    return (
      <section className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-400" />
        <h1 className="mt-4 text-lg font-semibold text-white">
          Acesso restrito a Owner e Gerente
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Autentique-se com perfil de gestão em <code>equipe_usuarios</code>{" "}
          para visualizar a Dashboard Executiva.
        </p>
      </section>
    );
  }

  return <DashboardShell data={data} />;
}

export default function PainelDashboardPage({
  searchParams,
}: DashboardPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-72 animate-pulse rounded-xl bg-[#111827]" />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-28 animate-pulse rounded-2xl bg-[#111827]" />
          </div>
        </div>
      }
    >
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
