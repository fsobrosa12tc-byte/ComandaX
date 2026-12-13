import { Suspense } from "react";
import { QrCode, ShoppingBag } from "lucide-react";

interface MesaPageProps {
  params: Promise<{ mesaId: string }>;
}

async function MesaHeader({ params }: MesaPageProps) {
  const { mesaId } = await params;

  return (
    <header className="flex items-center justify-between border-b border-slate-800 pb-4">
      <div className="flex items-center gap-2">
        <QrCode className="h-5 w-5 text-emerald-400" />
        <span className="text-sm font-semibold text-white">Mesa {mesaId}</span>
      </div>
      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
        Comanda Aberta
      </span>
    </header>
  );
}

export default function MesaPage({ params }: MesaPageProps) {
  return (
    <main className="flex min-h-screen flex-col justify-between p-5">
      <Suspense
        fallback={
          <header className="flex items-center justify-between border-b border-slate-800 pb-4">
            <span className="text-sm font-semibold text-slate-400">
              Carregando mesa...
            </span>
          </header>
        }
      >
        <MesaHeader params={params} />
      </Suspense>

      <section className="my-auto py-8">
        <h1 className="text-2xl font-semibold text-white">Cardápio Digital</h1>
        <p className="mt-2 text-sm text-slate-400">
          Informe apenas seu primeiro nome (opcional) para agilizar a entrega na
          mesa. Pagamento presencial no caixa.
        </p>
      </section>

      <footer className="border-t border-slate-800 pt-4">
        <button
          type="button"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
        >
          <ShoppingBag className="h-4 w-4" />
          <span>Ver Comanda</span>
        </button>
      </footer>
    </main>
  );
}
