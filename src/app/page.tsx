import {
  ArrowRight,
  BarChart3,
  QrCode,
  Sparkles,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const VALOR_CARDS = [
  {
    title: "Mesa Digital Anti-Trote",
    description:
      "Leitura de QR Code com liberação instantânea pelo garçom e divisão inteligente de conta no pré-fechamento.",
    icon: QrCode,
    accent: "text-emerald-400",
    borderHover: "hover:border-emerald-500/40",
  },
  {
    title: "IA de Upsell & Cozinha Ágil",
    description:
      "Recomendações automáticas no carrinho que elevam o ticket médio e disparo direto para impressoras térmicas (ESC/POS).",
    icon: Sparkles,
    accent: "text-cyan-400",
    borderHover: "hover:border-cyan-500/40",
  },
  {
    title: "Gestão & Caixa em Tempo Real",
    description:
      "Controle completo de mesas, cardápio com pausa rápida, frente de caixa e dashboard gerencial.",
    icon: BarChart3,
    accent: "text-amber-400",
    borderHover: "hover:border-amber-500/40",
  },
] as const;

export default function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#090E1A] text-slate-50">
      {/* Brilho ambiental sutil */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[44rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-emerald-500/15 via-cyan-500/10 to-transparent blur-3xl"
      />

      {/* Navbar Superior */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090E1A]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-3">
            <div className="relative h-9 w-9 overflow-hidden rounded-xl border border-slate-800 bg-[#111827] p-0.5">
              <Image
                src="/Logo.jpeg"
                alt="Logo ComandaX"
                fill
                sizes="36px"
                className="object-contain"
                priority
              />
            </div>
            <span className="text-base font-semibold tracking-tight text-white">
              ComandaX
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-xl border border-slate-800 bg-[#111827]/80 px-4 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-700 hover:text-white"
            >
              Entrar
            </Link>
            <Link
              href="/login"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#10B981] px-4 text-xs font-semibold text-slate-950 shadow-md shadow-emerald-500/20 transition-colors hover:bg-emerald-400"
            >
              <span>Acessar Painel</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-16 sm:py-24">
        <section className="mx-auto max-w-3xl text-center">
          <div className="mx-auto mb-6 inline-flex items-center gap-3.5 rounded-2xl border border-emerald-500/30 bg-[#111827]/90 px-4 py-2.5 shadow-xl shadow-emerald-500/10">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-slate-800 bg-[#090E1A] p-1">
              <Image
                src="/Logo.jpeg"
                alt="Logo Oficial ComandaX"
                fill
                sizes="56px"
                className="rounded-xl object-contain"
                priority
              />
            </div>
            <div className="text-left">
              <p className="text-base font-bold tracking-tight text-white">
                ComandaX
              </p>
              <p className="text-[11px] font-medium text-emerald-400">
                Powered by Marks AI
              </p>
            </div>
          </div>

          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-[#111827]/90 px-3.5 py-1 text-xs font-medium text-cyan-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              SaaS Multi-Tenant • Restaurantes, Bares e Lancherias
            </span>
          </div>

          <h1 className="mt-6 text-3xl font-semibold leading-tight tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
            Autoatendimento inteligente via QR Code e gestão completa do salão ao
            caixa.
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
            Elimine filas de pedidos com cardápio digital sem instalação de app,
            trava anti-trote via garçom, sugestões de upsell com IA e impressão
            térmica automática na cozinha — tudo sincronizado em tempo real.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/login"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/25 transition-colors hover:bg-emerald-400 sm:w-auto"
            >
              <span>Começar Agora / Entrar com Google</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <a
              href="#recursos"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-slate-800 bg-[#111827]/80 px-6 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-700 hover:bg-[#1E293B]/60 sm:w-auto"
            >
              Conhecer Recursos
            </a>
          </div>
        </section>

        {/* 3 Cards Compactos de Valor Operacional */}
        <section
          id="recursos"
          className="mt-16 grid gap-4 scroll-mt-24 sm:mt-20 md:grid-cols-3"
        >
          {VALOR_CARDS.map(({ title, description, icon: Icon, accent, borderHover }) => (
            <article
              key={title}
              className={`rounded-2xl border border-slate-800/90 bg-[#111827]/80 p-6 backdrop-blur-sm transition-colors ${borderHover}`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#090E1A]">
                <Icon className={`h-5 w-5 ${accent}`} />
              </div>
              <h2 className="mt-4 text-base font-semibold text-white">
                {title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-400 sm:text-sm">
                {description}
              </p>
            </article>
          ))}
        </section>
      </main>

      {/* Footer Institucional Limpo */}
      <footer className="border-t border-slate-800/80 bg-[#090E1A]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-6 text-center sm:flex-row sm:text-left">
          <div className="flex items-center gap-2.5">
            <div className="relative h-7 w-7 overflow-hidden rounded-lg border border-slate-800 bg-[#111827] p-0.5">
              <Image
                src="/Logo.jpeg"
                alt="Logo ComandaX"
                fill
                sizes="28px"
                className="object-contain"
              />
            </div>
            <span className="text-sm font-semibold text-white">ComandaX</span>
          </div>

          <p className="text-xs text-slate-400">
            Um produto <strong className="font-semibold text-slate-200">Marks AI</strong>{" "}
            • Engenharia de Software &amp; Soluções em Inteligência Artificial
          </p>
        </div>
      </footer>
    </div>
  );
}
