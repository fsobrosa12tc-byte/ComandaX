import { QrCode } from "lucide-react";
import { Suspense } from "react";
import { MesaClienteShell } from "@/features/mesa/components/MesaClienteShell";
import { loadMesaBootstrap } from "@/features/mesa/data";

interface MesaTokenPageProps {
  params: Promise<{ slug: string; token: string }>;
}

function MesaLoadingFallback() {
  return (
    <main className="flex min-h-screen flex-col justify-between bg-[#090E1A] px-5 py-8 text-slate-50">
      <div className="space-y-3">
        <div className="mx-auto h-14 w-14 animate-pulse rounded-2xl bg-[#111827]" />
        <div className="mx-auto h-5 w-40 animate-pulse rounded-lg bg-[#111827]" />
      </div>
      <div className="space-y-3">
        <div className="h-24 w-full animate-pulse rounded-2xl bg-[#111827]" />
        <div className="h-24 w-full animate-pulse rounded-2xl bg-[#111827]" />
        <div className="h-24 w-full animate-pulse rounded-2xl bg-[#111827]" />
      </div>
      <div className="h-12 w-full animate-pulse rounded-xl bg-[#111827]" />
    </main>
  );
}

async function MesaContent({ params }: MesaTokenPageProps) {
  const { slug, token } = await params;
  const bootstrap = await loadMesaBootstrap(slug, token);

  if (!bootstrap) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#090E1A] px-6 text-center text-slate-50">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-[#111827]">
          <QrCode className="h-7 w-7 text-amber-400" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-white">
          QR Code não encontrado
        </h1>
        <p className="mt-2 max-w-xs text-sm text-slate-400">
          Não foi possível localizar esta mesa ou o restaurante está
          temporariamente indisponível. Peça ajuda a um garçom.
        </p>
      </main>
    );
  }

  return <MesaClienteShell initialData={bootstrap} />;
}

export default function MesaTokenPage({ params }: MesaTokenPageProps) {
  return (
    <div className="min-h-screen bg-[#090E1A]">
      <div className="mx-auto min-h-screen w-full max-w-[428px] border-x border-slate-800/70 bg-[#090E1A]">
        <Suspense fallback={<MesaLoadingFallback />}>
          <MesaContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}
