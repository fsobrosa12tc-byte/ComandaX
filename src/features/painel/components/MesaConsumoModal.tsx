"use client";

import {
  ArrowRight,
  Clock,
  DoorOpen,
  Plus,
  Receipt,
  User,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  formatCurrencyBRL,
  formatMesaLabel,
  formatNumeroPedido,
} from "@/features/mesa/format";
import type { ConsumoMesaDetalhe, StatusPedido } from "../types";

interface MesaConsumoModalProps {
  mesaNumero: string;
  loading: boolean;
  detalhe: ConsumoMesaDetalhe | null;
  errorMessage: string | null;
  isSubmitting: boolean;
  onClose: () => void;
  onLancarPedido: (mesaId: string) => void;
  onSolicitarFechamento: (mesaId: string, sessaoMesaId: string) => void;
  onFecharMesa: (mesaId: string, sessaoMesaId: string) => void;
  canCancelarSemConsumo?: boolean;
  readOnlySalao?: boolean;
  onCancelarMesaVazia?: (mesaId: string, sessaoMesaId: string) => void;
}

const PEDIDO_STATUS_BADGE: Record<
  StatusPedido,
  { label: string; className: string }
> = {
  recebido: {
    label: "Recebido",
    className: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  },
  em_preparo: {
    label: "Em preparo",
    className: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  pronto: {
    label: "Pronto",
    className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  entregue: {
    label: "Entregue",
    className: "bg-slate-800 text-slate-300 border-slate-700",
  },
  cancelado: {
    label: "Cancelado",
    className: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
};

function formatDurationMinutes(abertaEm: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(abertaEm).getTime());
  const totalMin = Math.floor(diffMs / 60000);
  if (totalMin < 60) return `${totalMin} min`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

export function MesaConsumoModal({
  mesaNumero,
  loading,
  detalhe,
  errorMessage,
  isSubmitting,
  onClose,
  onLancarPedido,
  onSolicitarFechamento,
  onFecharMesa,
  canCancelarSemConsumo = false,
  readOnlySalao = false,
  onCancelarMesaVazia,
}: MesaConsumoModalProps) {
  const [confirmandoFechamento, setConfirmandoFechamento] = useState(false);
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false);
  const [duracao, setDuracao] = useState("0 min");

  const semConsumo = detalhe
    ? detalhe.pedidos.filter((p) => p.status !== "cancelado").length === 0 &&
      detalhe.totalParcial <= 0
    : false;

  useEffect(() => {
    if (!detalhe?.sessao.aberta_em) return;
    const update = () =>
      setDuracao(formatDurationMinutes(detalhe.sessao.aberta_em));
    update();
    const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, [detalhe?.sessao.aberta_em]);

  const isFechamento = detalhe?.mesa.status === "fechamento_solicitado";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Consumo da ${formatMesaLabel(mesaNumero)}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl border border-slate-800 bg-[#090E1A] shadow-2xl sm:rounded-2xl">
        {/* Cabeçalho */}
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-xl font-bold text-white">
                {formatMesaLabel(mesaNumero)}
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isFechamento
                    ? "bg-cyan-500/20 text-cyan-300"
                    : "bg-emerald-500/15 text-emerald-400"
                }`}
              >
                {isFechamento ? "Fechamento Solicitado" : "Ocupada"}
              </span>
            </div>

            {detalhe ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-cyan-400" />
                  Aberta às{" "}
                  {new Date(detalhe.sessao.aberta_em).toLocaleTimeString(
                    "pt-BR",
                    {
                      timeZone: "America/Sao_Paulo",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )}
                </span>
                <span>•</span>
                <span className="font-medium text-amber-300">
                  Permanência: {duracao}
                </span>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de consumo"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Lista Discriminada de Pedidos e Itens */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-3">
              <div className="h-24 animate-pulse rounded-2xl bg-[#111827]" />
              <div className="h-24 animate-pulse rounded-2xl bg-[#111827]" />
            </div>
          ) : errorMessage ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-300">
              {errorMessage}
            </div>
          ) : !detalhe || detalhe.pedidos.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center">
              <UtensilsCrossed className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                Nenhum pedido lançado nesta sessão ainda
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Os pedidos feitos pelo QR Code ou via Pedido Assistido aparecerão
                aqui.
              </p>
            </div>
          ) : (
            detalhe.pedidos.map((pedido) => {
              const badge = PEDIDO_STATUS_BADGE[pedido.status];
              return (
                <article
                  key={pedido.id}
                  className="rounded-2xl border border-slate-800 bg-[#111827] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-white">
                        {formatNumeroPedido(
                          pedido.numero_pedido_dia,
                          pedido.numero_sequencial
                        )}
                      </span>
                      <span className="text-slate-400">
                        •{" "}
                        {new Date(pedido.created_at).toLocaleTimeString(
                          "pt-BR",
                          {
                            timeZone: "America/Sao_Paulo",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )}
                      </span>
                      {pedido.cliente_nome_opcional ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#090E1A] px-2 py-0.5 text-cyan-300">
                          <User className="h-3 w-3" />
                          {pedido.cliente_nome_opcional}
                        </span>
                      ) : null}
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <ul className="mt-3 space-y-2.5">
                    {pedido.itens.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-white">
                            <span className="font-semibold text-emerald-400">
                              {item.quantidade}x
                            </span>{" "}
                            {item.produto_nome}
                          </p>
                          {item.adicionais.length > 0 ? (
                            <p className="mt-0.5 text-slate-400">
                              +{" "}
                              {item.adicionais
                                .map((a) =>
                                  a.preco_adicional > 0
                                    ? `${a.nome} (+${formatCurrencyBRL(
                                        a.preco_adicional
                                      )})`
                                    : a.nome
                                )
                                .join(", ")}
                            </p>
                          ) : null}
                          {item.observacao ? (
                            <p className="mt-1 inline-block rounded-md border border-amber-800/50 bg-amber-950/40 px-2 py-0.5 text-xs font-medium text-amber-300">
                              Obs: {item.observacao}
                            </p>
                          ) : null}
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-slate-200">
                          {formatCurrencyBRL(item.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {pedido.observacao_geral ? (
                    <div className="mt-3 rounded-lg border border-amber-800/50 bg-amber-950/40 px-3 py-1.5 text-xs font-medium text-amber-300">
                      Obs geral: {pedido.observacao_geral}
                    </div>
                  ) : null}
                </article>
              );
            })
          )}
        </div>

        {/* Rodapé Financeiro e Ações Rápidas */}
        {detalhe ? (
          <footer className="space-y-3 border-t border-slate-800 bg-[#111827]/70 px-5 py-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Total Parcial da Mesa
              </span>
              <span className="text-xl font-bold text-emerald-400">
                {formatCurrencyBRL(detalhe.totalParcial)}
              </span>
            </div>

            {!readOnlySalao ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onLancarPedido(detalhe.mesa.id)}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>+ Fazer Pedido para esta Mesa</span>
              </button>
            ) : null}

            <div className={`grid gap-2.5 ${readOnlySalao ? "grid-cols-1" : "sm:grid-cols-2"}`}>
              {!readOnlySalao ? (
                <button
                  type="button"
                  disabled={isSubmitting || isFechamento}
                  onClick={() =>
                    onSolicitarFechamento(detalhe.mesa.id, detalhe.sessao.id)
                  }
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 text-xs font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20 disabled:opacity-50"
                >
                  <Receipt className="h-4 w-4" />
                  <span>
                    {isFechamento
                      ? "Fechamento já Enviado ao Caixa"
                      : "Solicitar Fechamento / Enviar ao Caixa"}
                  </span>
                </button>
              ) : null}

              <Link
                href={`/painel/caixa?mesaId=${detalhe.mesa.id}`}
                className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
              >
                <span>Ir para Recebimento no Caixa</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {!readOnlySalao && canCancelarSemConsumo && semConsumo && onCancelarMesaVazia ? (
              confirmandoCancelamento ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3">
                  <p className="text-xs font-medium text-rose-200">
                    Cancelar abertura de {formatMesaLabel(mesaNumero)} sem consumo e retornar para Livre?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setConfirmandoCancelamento(false)}
                      className="rounded-lg border border-slate-700 bg-[#090E1A] px-3 py-1.5 text-xs font-semibold text-slate-300"
                    >
                      Voltar
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() =>
                        onCancelarMesaVazia(detalhe.mesa.id, detalhe.sessao.id)
                      }
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                    >
                      {isSubmitting ? "Cancelando..." : "Confirmar Cancelamento"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setConfirmandoCancelamento(true)}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/25 px-4 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-950/50 disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                  <span>Cancelar Abertura (Sem Consumo)</span>
                </button>
              )
            ) : null}

            {!readOnlySalao ? (
              confirmandoFechamento ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3">
                  <p className="text-xs font-medium text-rose-200">
                    Encerrar esta sessão e liberar {formatMesaLabel(mesaNumero)} imediatamente para o próximo cliente?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setConfirmandoFechamento(false)}
                      className="rounded-lg border border-slate-700 bg-[#090E1A] px-3 py-1.5 text-xs font-semibold text-slate-300"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() =>
                        onFecharMesa(detalhe.mesa.id, detalhe.sessao.id)
                      }
                      className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-60"
                    >
                      {isSubmitting ? "Liberando..." : "Confirmar Liberação"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setConfirmandoFechamento(true)}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 disabled:opacity-50"
                >
                  <DoorOpen className="h-4 w-4" />
                  <span>Fechar Mesa (Liberar p/ Próximo Cliente)</span>
                </button>
              )
            ) : null}
          </footer>
        ) : null}
      </div>
    </div>
  );
}
