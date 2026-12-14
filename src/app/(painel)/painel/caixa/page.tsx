import { ShieldAlert } from "lucide-react";
import { Suspense } from "react";
import { CaixaShell } from "@/features/painel/components/CaixaShell";
import { loadCaixaBootstrap } from "@/features/painel/data";

interface PainelCaixaPageProps {
  searchParams: Promise<{ mesaId?: string }>;
}

async function CaixaContent({ searchParams }: PainelCaixaPageProps) {
  const [{ mesaId }, data] = await Promise.all([
    searchParams,
    loadCaixaBootstrap(),
  ]);

  if (!data) {
    return (
      <section className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-400" />
        <h1 className="mt-4 text-lg font-semibold text-white">
          Acesso restrito ao Caixa / Gerência
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Faça login com uma conta vinculada em <code>equipe_usuarios</code> para
          operar a frente de caixa em tempo real.
        </p>
      </section>
    );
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
