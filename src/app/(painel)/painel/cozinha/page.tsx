import { ShieldAlert } from "lucide-react";
import { Suspense } from "react";
import { CozinhaKanbanShell } from "@/features/cozinha/components/CozinhaKanbanShell";
import { loadCozinhaBootstrap } from "@/features/cozinha/data";

async function CozinhaContent() {
  const data = await loadCozinhaBootstrap();

  if (!data) {
    return (
      <section className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-400" />
        <h1 className="mt-4 text-lg font-semibold text-white">
          Acesso restrito à equipe do restaurante
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Faça login com uma conta vinculada em <code>equipe_usuarios</code> para
          acompanhar os pedidos da cozinha em tempo real.
        </p>
      </section>
    );
  }

  return <CozinhaKanbanShell initialData={data} />;
}

export default function PainelCozinhaPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-16 w-full animate-pulse rounded-2xl bg-[#111827]" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="h-80 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-80 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-80 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="h-80 animate-pulse rounded-2xl bg-[#111827]" />
          </div>
        </div>
      }
    >
      <CozinhaContent />
    </Suspense>
  );
}
