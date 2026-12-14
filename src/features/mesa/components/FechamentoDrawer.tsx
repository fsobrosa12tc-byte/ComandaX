"use client";

import { Check, ListChecks, Minus, Plus, Receipt, Users, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  formatCurrencyBRL,
  formatMesaLabel,
  getSaldoAbertoItem,
  getValorPagoItem,
} from "../format";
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
    valorItensSelecionados?: number;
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
  const [qtdPessoasItens, setQtdPessoasItens] = useState(1);
  const [pagadorNome, setPagadorNome] = useState("");
  const [selecaoItens, setSelecaoItens] = useState<Record<string, boolean>>({});

  const itensConsumidos = useMemo(
    () =>
      pedidos
        .filter((p) => p.status !== "cancelado")
        .flatMap((pedido) =>
          pedido.itens
            .filter((item) => getSaldoAbertoItem(item) > 0.01)
            .map((item) => ({
              ...item,
              clienteNome: pedido.cliente_nome_opcional,
              valorPagoAtual: getValorPagoItem(item),
              saldoAberto: getSaldoAbertoItem(item),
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

    let valorItensSelecionados = 0;

    for (const item of itensConsumidos) {
      if (!selecaoItens[item.id]) continue;
      valorItensSelecionados += item.saldoAberto;
      selecionados.push({
        pedidoItemId: item.id,
        produtoNome: item.produto_nome,
        fracaoDivisao: qtdPessoasItens,
        valorParcela: Number((item.saldoAberto / qtdPessoasItens).toFixed(2)),
      });
    }

    const totalSelecionadosRounded = Number(valorItensSelecionados.toFixed(2));
    const valorSuaParte = Number(
      (totalSelecionadosRounded / Math.max(1, qtdPessoasItens)).toFixed(2)
    );
    const restanteNaMesa = Math.max(
      0,
      Number((totalMesa - valorSuaParte).toFixed(2))
    );

    return {
      selecionados,
      valorItensSelecionados: totalSelecionadosRounded,
      valorSuaParte,
      restanteNaMesa,
    };
  }, [itensConsumidos, selecaoItens, qtdPessoasItens, totalMesa]);

  const toggleItem = (itemId: string) => {
    setSelecaoItens((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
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
      qtdPessoasDivisao: qtdPessoasItens,
      pagadorNome: pagadorNome.trim() || undefined,
      valorItensSelecionados: resumoPorItens.valorItensSelecionados,
      valorIndividualCalculado: resumoPorItens.valorSuaParte,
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
                const isChecked = Boolean(selecaoItens[item.id]);
                const hasPagamentoParcial = item.valorPagoAtual > 0.01;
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
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white">
                            {item.quantidade}x {item.produto_nome}
                          </p>
                          {hasPagamentoParcial ? (
                            <p className="mt-0.5 inline-flex flex-wrap items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                              Já pago: {formatCurrencyBRL(item.valorPagoAtual)} • Resta:{" "}
                              {formatCurrencyBRL(item.saldoAberto)}
                            </p>
                          ) : item.clienteNome ? (
                            <p className="text-[11px] text-slate-400">
                              Pedido por {item.clienteNome}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="text-sm font-semibold text-slate-200">
                          {formatCurrencyBRL(item.saldoAberto)}
                        </span>
                        {hasPagamentoParcial ? (
                          <p className="text-[10px] text-slate-500">
                            de {formatCurrencyBRL(item.subtotal)}
                          </p>
                        ) : null}
                      </div>
                    </button>
                  </div>
                );
              })}

              {itensConsumidos.length > 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-slate-200">
                        Dividir estes itens por quantas pessoas?
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {qtdPessoasItens === 1
                          ? "Pagamento integral dos itens selecionados"
                          : `Cada pessoa paga 1/${qtdPessoasItens} do total selecionado`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Diminuir pessoas na divisão dos itens"
                        onClick={() =>
                          setQtdPessoasItens((n) => Math.max(1, n - 1))
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#090E1A] text-white"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-7 text-center text-base font-bold text-white">
                        {qtdPessoasItens}
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar pessoas na divisão dos itens"
                        onClick={() =>
                          setQtdPessoasItens((n) => Math.min(20, n + 1))
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="space-y-2 rounded-xl border border-amber-500/30 bg-[#111827] p-4">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Subtotal dos Itens Selecionados</span>
                  <span className="font-semibold text-white">
                    {formatCurrencyBRL(resumoPorItens.valorItensSelecionados)}
                  </span>
                </div>

                {qtdPessoasItens > 1 ? (
                  <div className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2">
                    <span className="text-xs font-semibold text-emerald-300">
                      Sua parte (1 de {qtdPessoasItens} pessoas)
                    </span>
                    <span className="text-lg font-bold text-emerald-400">
                      {formatCurrencyBRL(resumoPorItens.valorSuaParte)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      Valor a pagar agora
                    </span>
                    <span className="text-xl font-bold text-amber-400">
                      {formatCurrencyBRL(resumoPorItens.valorSuaParte)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                  <span>Restante que ficará em aberto na mesa</span>
                  <span className="font-semibold text-amber-300">
                    {formatCurrencyBRL(resumoPorItens.restanteNaMesa)}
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
