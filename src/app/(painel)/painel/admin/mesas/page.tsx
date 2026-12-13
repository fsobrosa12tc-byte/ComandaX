import { ShieldAlert } from "lucide-react";
import { Suspense } from "react";
import { MesasAdminShell } from "@/features/admin/components/MesasAdminShell";
import { loadMesasAdminData } from "@/features/admin/data";

async function MesasAdminContent() {
  const data = await loadMesasAdminData();
  if (!data) {
    return (
      <section className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-400" />
        <h1 className="mt-4 text-lg font-semibold text-white">
          Acesso restrito a Owner e Gerente
        </h1>
      </section>
    );
  }
  return <MesasAdminShell initialData={data} />;
}

export default function PainelAdminMesasPage() {
  return (
    <Suspense
      fallback={<div className="h-64 animate-pulse rounded-2xl bg-[#111827]" />}
    >
      <MesasAdminContent />
    </Suspense>
  );
}
