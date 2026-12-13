import { ShieldAlert } from "lucide-react";
import { Suspense } from "react";
import { CardapioAdminShell } from "@/features/admin/components/CardapioAdminShell";
import { loadCardapioAdminData } from "@/features/admin/data";

async function CardapioAdminContent() {
  const data = await loadCardapioAdminData();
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
  return <CardapioAdminShell initialData={data} />;
}

export default function PainelAdminCardapioPage() {
  return (
    <Suspense
      fallback={<div className="h-64 animate-pulse rounded-2xl bg-[#111827]" />}
    >
      <CardapioAdminContent />
    </Suspense>
  );
}
