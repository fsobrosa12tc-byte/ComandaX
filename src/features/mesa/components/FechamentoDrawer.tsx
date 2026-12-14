"use client";

import { Check, ListChecks, Minus, Plus, Receipt, Users, X } from "lucide-react";
import { useMemo, useState } from "react";
import { formatCurrencyBRL, formatMesaLabel } from "../format";
import type { ModoFechamentoConta, PedidoComItens } from "../types";

interface FechamentoDrawerProps {
  mesaNumero: string;
  pedidos: PedidoComItens[];
  totalMesa: number;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    modoFechamento: ModoFechamentoConta;
    qtdPessoasDivisao?: number;
    pagadorNome?: string;
    valorIndividualCalculado?: number;
    itensSelecionados?: Array<{
      pedidoItemId: string;
      produtoNome: string;
      fracaoDivisao: number;
      valorParcela: number;
    }>;
  }) => void;
}

export function FechamentoDrawer({
  mesaNumero,
  pedidos,
  totalMesa,
  isSubmitting,
  onClose,
  onConfirm,
}: FechamentoDrawerProps) {
  const [modo, setModo] = useState<ModoFechamentoConta>("integral");
  const [qtdPessoas, setQtdPessoas] = useState(2);
  const [pagadorNome, setPagadorNome] = useState("");
  const [selecaoItens, setSelecaoItens] = useState<Record<string, number>>({});

  const itensConsumidos = useMemo(
    () =>
      pedidos
        .filter((p) => p.status !== "cancelado")
        .flatMap((pedido) =>
          pedido.itens
            .filter((item) => !item.pago)
            .map((item) => ({
              ...item,
              clienteNome: pedido.cliente_nome_opcional,
            }))
        ),
    [pedidos]
  );

  const valorPorPessoaIgualitario = useMemo(
    () => (qtdPessoas > 0 ? totalMesa / qtdPessoas : totalMesa),
    [qtdPessoas, totalMesa]
  );

  const resumoPorItens = useMemo(() => {
    const selecionados: Array<{
      pedidoItemId: string;
      produtoNome: string;
      fracaoDivisao: number;
      valorParcela: number;
    }> = [];

    let subtotalIndividual = 0;

    for (const item of itensConsumidos) {
      const fracao = selecaoItens[item.id];
      if (!fracao) continue;
      const valorParcela = item.subtotal / fracao;
      subtotalIndividual += valorParcela;
      selecionados.push({
        pedidoItemId: item.id,
        produtoNome: item.produto_nome,
        fracaoDivisao: fracao,
        valorParcela: Number(valorParcela.toFixed(2)),
      });
    }

    return {
      selecionados,
      subtotalIndividual: Number(subtotalIndividual.toFixed(2)),
    };
  }, [itensConsumidos, selecaoItens]);

  const toggleItem = (itemId: string) => {
    setSelecaoItens((prev) => {
      if (prev[itemId]) {
        const next = { ...prev };
        delete next[itemId];
        return next;
      }
      return { ...prev, [itemId]: 1 };
    });
  };

  const setFracaoItem = (itemId: string, fracao: number) => {
    setSelecaoItens((prev) => ({ ...prev, [itemId]: fracao }));
  };

  const handleConfirm = () => {
    if (modo === "integral") {
      onConfirm({
        modoFechamento: "integral",
        valorIndividualCalculado: totalMesa,
      });
      return;
    }

    if (modo === "igualitario") {
      onConfirm({
        modoFechamento: "igualitario",
        qtdPessoasDivisao: qtdPessoas,
        valorIndividualCalculado: Number(valorPorPessoaIgualitario.toFixed(2)),
      });
      return;
    }

    onConfirm({
      modoFechamento: "por_itens",
      pagadorNome: pagadorNome.trim() || undefined,
      valorIndividualCalculado: resumoPorItens.subtotalIndividual,
      itensSelecionados: resumoPorItens.selecionados,
    });
  };

  const canConfirm =
    modo !== "por_itens" || resumoPorItens.selecionados.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Solicitar fechamento da conta"
    >
      <div className="flex max-h-[92vh] w-full max-w-[428px] flex-col rounded-t-3xl border-t border-slate-800 bg-[#090E1A]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Fechamento • {formatMesaLabel(mesaNumero)}
            </h2>
            <p className="text-xs text-slate-400">
              Pagamento presencial no caixa (Cartão, PIX ou Dinheiro)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pré-fechamento"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setModo("integral")}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                modo === "integral"
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-[#111827] text-slate-400"
              }`}
            >
              <Receipt className="h-4 w-4" />
              <span>Integral</span>
            </button>

            <button
              type="button"
              onClick={() => setModo("igualitario")}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                modo === "igualitario"
                  ? "border-cyan-500 bg-cyan-500/15 text-cyan-300"
                  : "border-slate-800 bg-[#111827] text-slate-400"
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Igualitária</span>
            </button>

            <button
              type="button"
              onClick={() => setModo("por_itens")}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium transition-colors ${
                modo === "por_itens"
                  ? "border-amber-500 bg-amber-500/15 text-amber-300"
                  : "border-slate-800 bg-[#111827] text-slate-400"
              }`}
            >
              <ListChecks className="h-4 w-4" />
              <span>Por Itens</span>
            </button>
          </div>

          {modo === "integral" ? (
            <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5 text-center">
              <p className="text-xs text-slate-400">Valor total da mesa</p>
              <p className="mt-1 text-3xl font-bold text-emerald-400">
                {formatCurrencyBRL(totalMesa)}
              </p>
              <p className="mt-2 text-xs text-slate-400">
                O caixa receberá o aviso de fechamento integral da mesa.
              </p>
            </div>
          ) : null}

          {modo === "igualitario" ? (
            <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5 text-center">
              <p className="text-xs text-slate-400">Dividir conta entre</p>
              <div className="mt-3 flex items-center justify-center gap-4">
                <button
                  type="button"
                  aria-label="Diminuir número de pessoas"
                  onClick={() => setQtdPessoas((n) => Math.max(2, n - 1))}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-[#090E1A] text-white"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <div className="min-w-24">
                  <span className="text-2xl font-bold text-white">
                    {qtdPessoas}
                  </span>
                  <p className="text-[11px] text-slate-400">pessoas</p>
                </div>
                <button
                  type="button"
                  aria-label="Aumentar número de pessoas"
                  onClick={() => setQtdPessoas((n) => Math.min(20, n + 1))}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 rounded-xl border border-slate-800 bg-[#090E1A] p-4">
                <p className="text-xs text-slate-400">Valor exato por pessoa</p>
                <p className="mt-1 text-2xl font-bold text-cyan-400">
                  {formatCurrencyBRL(valorPorPessoaIgualitario)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Total da mesa: {formatCurrencyBRL(totalMesa)}
                </p>
              </div>
            </div>
          ) : null}

          {modo === "por_itens" ? (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-400">
                Selecione apenas os itens em aberto que você vai pagar agora. Os demais permanecerão abertos na mesa.
              </p>

              <div>
                <label
                  htmlFor="pagador-nome-itens"
                  className="block text-[11px] font-medium text-slate-300"
                >
                  Nome de quem vai pagar no caixa (opcional)
                </label>
                <input
                  id="pagador-nome-itens"
                  type="text"
                  maxLength={60}
                  value={pagadorNome}
                  onChange={(e) => setPagadorNome(e.target.value)}
                  placeholder="Ex: João"
                  className="mt-1 h-10 w-full rounded-xl border border-slate-800 bg-[#111827] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              {itensConsumidos.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center text-xs text-emerald-300">
                  Todos os itens desta comanda já foram marcados como pagos!
                </div>
              ) : null}

              {itensConsumidos.map((item) => {
                const fracao = selecaoItens[item.id];
                const isChecked = Boolean(fracao);
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isChecked
                        ? "border-amber-500/60 bg-amber-500/10"
                        : "border-slate-800 bg-[#111827]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className="flex w-full items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            isChecked
                              ? "border-amber-400 bg-amber-400 text-slate-950"
                              : "border-slate-600"
                          }`}
                        >
                          {isChecked ? <Check className="h-3.5 w-3.5" /> : null}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-white">
                            {item.quantidade}x {item.produto_nome}
                          </p>
                          {item.clienteNome ? (
                            <p className="text-[11px] text-slate-400">
                              Pedido por {item.clienteNome}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-slate-200">
                        {formatCurrencyBRL(item.subtotal)}
                      </span>
                    </button>

                    {isChecked ? (
                      <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/70 pt-2.5">
                        <span className="text-[11px] text-slate-300">
                          Compartilhado?
                        </span>
                        <div className="flex gap-1.5">
                          {[1, 2, 3, 4].map((divisor) => (
                            <button
                              key={divisor}
                              type="button"
                              onClick={() => setFracaoItem(item.id, divisor)}
                              className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold ${
                                fracao === divisor
                                  ? "bg-amber-400 text-slate-950"
                                  : "bg-[#090E1A] text-slate-300"
                              }`}
                            >
                              {divisor === 1 ? "Inteiro" : `÷ ${divisor}`}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}

              <div className="rounded-xl border border-amber-500/30 bg-[#111827] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    Seu subtotal individual
                  </span>
                  <span className="text-xl font-bold text-amber-400">
                    {formatCurrencyBRL(resumoPorItens.subtotalIndividual)}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <footer className="border-t border-slate-800 bg-[#090E1A] px-5 py-4">
          <button
            type="button"
            disabled={isSubmitting || !canConfirm}
            onClick={handleConfirm}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors active:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
          >
            <Receipt className="h-4 w-4" />
            <span>
              {isSubmitting
                ? "Notificando o caixa..."
                : modo === "por_itens"
                  ? "Solicitar Pagamento Destes Itens no Caixa"
                  : "Avisar Caixa e Solicitar Fechamento"}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}
