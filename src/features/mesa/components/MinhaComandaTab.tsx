"use client";

import {
  ArrowLeftRight,
  CheckCircle2,
  ChefHat,
  Clock,
  Receipt,
  Sparkles,
  User,
  XCircle,
} from "lucide-react";
import {
  formatCurrencyBRL,
  formatMesaLabel,
  formatNumeroPedido,
  getSaldoAbertoItem,
  getValorPagoItem,
} from "../format";
import type { PedidoComItens, StatusPedido } from "../types";

interface MinhaComandaTabProps {
  mesaNumero: string;
  pedidos: PedidoComItens[];
  subtotalAcumulado: number;
  totalPagoPorValor?: number;
  fechamentoSolicitado: boolean;
  onAbrirFechamento: () => void;
  onAbrirTrocaMesa: () => void;
}

const STATUS_BADGE: Record<
  StatusPedido,
  { label: string; className: string; icon: typeof Clock }
> = {
  recebido: {
    label: "Recebido",
    className: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
    icon: Clock,
  },
  em_preparo: {
    label: "Em preparo",
    className: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    icon: ChefHat,
  },
  pronto: {
    label: "Pronto",
    className: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    icon: Sparkles,
  },
  entregue: {
    label: "Entregue",
    className: "bg-slate-800 text-slate-300 border-slate-700",
    icon: CheckCircle2,
  },
  cancelado: {
    label: "Cancelado",
    className: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    icon: XCircle,
  },
};

export function MinhaComandaTab({
  mesaNumero,
  pedidos,
  subtotalAcumulado,
  totalPagoPorValor = 0,
  fechamentoSolicitado,
  onAbrirFechamento,
  onAbrirTrocaMesa,
}: MinhaComandaTabProps) {
  const totalPagoPorItens = pedidos
    .filter((p) => p.status !== "cancelado")
    .reduce(
      (acc, p) =>
        acc +
        p.itens.reduce((sum, i) => sum + getValorPagoItem(i), 0),
      0
    );
  const totalJaPago = Number((totalPagoPorItens + totalPagoPorValor).toFixed(2));

  return (
    <div className="flex flex-col px-4 py-4">
      <header className="rounded-2xl border border-slate-800 bg-[#111827] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-cyan-400">
              {formatMesaLabel(mesaNumero)} • Sincronizada em tempo real
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-white">
                Minha Comanda
              </h2>
              <button
                type="button"
                onClick={onAbrirTrocaMesa}
                className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-[#090E1A] px-2.5 py-1 text-[11px] font-medium text-cyan-300 transition-colors hover:border-cyan-500/50"
              >
                <ArrowLeftRight className="h-3 w-3" />
                <span>Trocar de Mesa</span>
              </button>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-400">
              {totalJaPago > 0 ? "Saldo em aberto" : "Subtotal da mesa"}
            </p>
            <p className="text-xl font-bold text-emerald-400">
              {formatCurrencyBRL(subtotalAcumulado)}
            </p>
            {totalJaPago > 0 ? (
              <p className="text-[11px] font-medium text-emerald-300/80">
                ✓ Já pago: {formatCurrencyBRL(totalJaPago)}
              </p>
            ) : null}
          </div>
        </div>

        {pedidos.length > 0 && subtotalAcumulado > 0 ? (
          <button
            type="button"
            onClick={onAbrirFechamento}
            className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors active:bg-cyan-400"
          >
            <Receipt className="h-4 w-4" />
            <span>
              {fechamentoSolicitado
                ? "Ver Opções de Divisão / Fechamento"
                : "Pedir a Conta e Dividir"}
            </span>
          </button>
        ) : null}

        {fechamentoSolicitado ? (
          <p className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-center text-xs font-medium text-amber-300">
            Caixa notificado! Você e seus colegas podem continuar acompanhando o cardápio normalmente.
          </p>
        ) : null}
      </header>

      <section className="mt-4 space-y-3">
        {pedidos.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center">
            <Receipt className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              Nenhum pedido enviado ainda
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Todos os celulares conectados nesta mesa verão os pedidos aqui em
              tempo real.
            </p>
          </div>
        ) : (
          pedidos.map((pedido) => {
            const badge = STATUS_BADGE[pedido.status];
            const StatusIcon = badge.icon;
            const totalPedido = pedido.itens.reduce(
              (acc, item) => acc + item.subtotal,
              0
            );

            return (
              <article
                key={pedido.id}
                className="rounded-2xl border border-slate-800 bg-[#111827] p-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <span className="rounded-md border border-slate-700 bg-[#090E1A] px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                      {formatNumeroPedido(
                        pedido.numero_pedido_dia,
                        pedido.numero_sequencial
                      )}
                    </span>
                    <User className="h-3.5 w-3.5 text-cyan-400" />
                    <span className="font-medium">
                      {pedido.cliente_nome_opcional || "Cliente da mesa"}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}
                  >
                    <StatusIcon className="h-3 w-3" />
                    {badge.label}
                  </span>
                </div>

                <ul className="mt-3 space-y-2.5">
                  {pedido.itens.map((item) => {
                    const valorPagoItem = getValorPagoItem(item);
                    const saldoAbertoItem = getSaldoAbertoItem(item);
                    const parcial = !item.pago && valorPagoItem > 0.01;
                    return (
                    <li
                      key={item.id}
                      className={`flex items-start justify-between gap-3 text-sm transition-opacity ${
                        item.pago ? "opacity-60" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-white">
                            <span className="text-emerald-400">
                              {item.quantidade}x
                            </span>{" "}
                            {item.produto_nome}
                          </p>
                          {item.pago ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              ✓ Pago
                              {item.pagador_nome ? ` (${item.pagador_nome})` : ""}
                            </span>
                          ) : parcial ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                              Pago parc.: {formatCurrencyBRL(valorPagoItem)} • Resta:{" "}
                              {formatCurrencyBRL(saldoAbertoItem)}
                            </span>
                          ) : null}
                        </div>
                        {item.adicionais_selecionados.length > 0 ? (
                          <p className="mt-0.5 text-xs text-slate-400">
                            +{" "}
                            {item.adicionais_selecionados
                              .map((a) => a.nome)
                              .join(", ")}
                          </p>
                        ) : null}
                        {item.observacao ? (
                          <p className="mt-1 inline-block rounded-md border border-amber-800/50 bg-amber-950/40 px-2 py-0.5 text-xs font-medium text-amber-300">
                            Obs: {item.observacao}
                          </p>
                        ) : null}
                      </div>
                      <div className="shrink-0 text-right">
                        <span
                          className={`font-medium ${
                            item.pago
                              ? "text-emerald-400 line-through"
                              : "text-slate-200"
                          }`}
                        >
                          {formatCurrencyBRL(
                            parcial ? saldoAbertoItem : item.subtotal
                          )}
                        </span>
                        {parcial ? (
                          <p className="text-[10px] text-slate-500">
                            de {formatCurrencyBRL(item.subtotal)}
                          </p>
                        ) : null}
                      </div>
                    </li>
                    );
                  })}
                </ul>

                {pedido.observacao_geral ? (
                  <div className="mt-3 rounded-lg border border-amber-800/50 bg-amber-950/40 px-3 py-1.5 text-xs font-medium text-amber-300">
                    Obs geral: {pedido.observacao_geral}
                  </div>
                ) : null}

                <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-xs text-slate-400">
                  <span>
                    {new Date(pedido.created_at).toLocaleTimeString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="font-semibold text-white">
                    {formatCurrencyBRL(totalPedido)}
                  </span>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
