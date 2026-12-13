import { ShieldAlert } from "lucide-react";
import { Suspense } from "react";
import { SalaoShell } from "@/features/painel/components/SalaoShell";
import { loadSalaoBootstrap } from "@/features/painel/data";

async function SalaoContent() {
  const data = await loadSalaoBootstrap();

  if (!data) {
    return (
      <section className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-400" />
        <h1 className="mt-4 text-lg font-semibold text-white">
          Acesso restrito à equipe do restaurante
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Faça login com uma conta vinculada em <code>equipe_usuarios</code> para
          acessar o mapa em tempo real do salão.
        </p>
      </section>
    );
  }

  return <SalaoShell initialData={data} />;
}

export default function PainelSalaoPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-64 animate-pulse rounded-xl bg-[#111827]" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="h-32 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-32 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-32 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-32 animate-pulse rounded-2xl bg-[#111827]" />
          </div>
        </div>
      }
    >
      <SalaoContent />
    </Suspense>
  );
}
