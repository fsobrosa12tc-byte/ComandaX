"use client";

import Image from "next/image";
import { BellRing, Clock, Lock, ShieldCheck, UtensilsCrossed } from "lucide-react";
import { formatMesaLabel } from "../format";
import type { MesaPublica, RestaurantePublico } from "../types";

interface TravaAntiTroteProps {
  restaurante: RestaurantePublico;
  mesa: MesaPublica;
  aberturaSolicitada: boolean;
  isSubmitting: boolean;
  errorMessage: string | null;
  onSolicitarAbertura: () => void;
}

export function TravaAntiTrote({
  restaurante,
  mesa,
  aberturaSolicitada,
  isSubmitting,
  errorMessage,
  onSolicitarAbertura,
}: TravaAntiTroteProps) {
  const aguardando =
    aberturaSolicitada || mesa.status === "aguardando_abertura";

  return (
    <main className="flex min-h-screen flex-col justify-between bg-[#090E1A] px-5 py-8 text-slate-50">
      <header className="flex flex-col items-center text-center">
        {restaurante.logo_url ? (
          <div className="relative h-16 w-16 overflow-hidden rounded-2xl border border-slate-800 bg-[#111827]">
            <Image
              src={restaurante.logo_url}
              alt={restaurante.nome}
              fill
              sizes="64px"
              className="object-cover"
              priority
            />
          </div>
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10">
            <UtensilsCrossed className="h-7 w-7 text-emerald-400" />
          </div>
        )}

        <h1 className="mt-4 text-xl font-semibold tracking-tight text-white">
          {restaurante.nome}
        </h1>
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-[#111827] px-3.5 py-1 text-xs font-medium text-cyan-400">
          <span>{formatMesaLabel(mesa.numero_identificador)}</span>
        </div>
      </header>

      <section className="my-auto py-8">
        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6 text-center">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              aguardando
                ? "bg-amber-500/15 text-amber-400"
                : "bg-slate-800 text-slate-300"
            }`}
          >
            {aguardando ? (
              <Clock className="h-7 w-7 animate-pulse" />
            ) : (
              <Lock className="h-6 w-6" />
            )}
          </div>

          <h2 className="mt-4 text-lg font-semibold text-white">
            {aguardando
              ? "Aguardando liberação do garçom..."
              : "Mesa pronta para iniciar"}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {aguardando
              ? "Recebemos seu aviso! Assim que o garçom confirmar sua chegada, o cardápio será desbloqueado automaticamente nesta tela."
              : "Para segurança do seu atendimento, toque no botão abaixo para avisar o garçom e liberar os pedidos desta mesa."}
          </p>

          {aguardando ? (
            <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
              <span>Conectado em tempo real — não precisa atualizar a página</span>
            </div>
          ) : null}

          {errorMessage ? (
            <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMessage}
            </p>
          ) : null}
        </div>
      </section>

      <footer className="space-y-3">
        {!aguardando ? (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onSolicitarAbertura}
            className="flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition-colors active:bg-emerald-400 disabled:opacity-60"
          >
            <BellRing className="h-5 w-5" />
            <span>
              {isSubmitting
                ? "Avisando o garçom..."
                : "Solicitar Abertura da Mesa ao Garçom"}
            </span>
          </button>
        ) : null}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500/80" />
          <span>Sem cadastro obrigatório • Pagamento presencial no caixa</span>
        </div>
      </footer>
    </main>
  );
}
