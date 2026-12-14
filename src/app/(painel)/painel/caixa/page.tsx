import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CaixaShell } from "@/features/painel/components/CaixaShell";
import { loadCaixaBootstrap } from "@/features/painel/data";
import { canOperateCaixa, getDefaultRouteForRole } from "@/lib/rbac";

interface PainelCaixaPageProps {
  searchParams: Promise<{ mesaId?: string }>;
}

async function CaixaContent({ searchParams }: PainelCaixaPageProps) {
  const [{ mesaId }, data] = await Promise.all([
    searchParams,
    loadCaixaBootstrap(),
  ]);

  if (!data) {
    redirect("/login?next=/painel/caixa");
  }

  if (!canOperateCaixa(data.staff.role, data.staff.email)) {
    redirect(getDefaultRouteForRole(data.staff.role, data.staff.email));
  }

  return <CaixaShell initialData={data} initialMesaId={mesaId} />;
}

export default function PainelCaixaPage({ searchParams }: PainelCaixaPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-72 animate-pulse rounded-xl bg-[#111827]" />
          <div className="h-40 animate-pulse rounded-2xl bg-[#111827]" />
        </div>
      }
    >
      <CaixaContent searchParams={searchParams} />
    </Suspense>
  );
}
