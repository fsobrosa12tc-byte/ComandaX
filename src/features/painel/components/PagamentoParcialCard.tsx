"use client";

import {
  Banknote,
  Check,
  CheckCircle2,
  CreditCard,
  DoorOpen,
  QrCode,
  Split,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatCurrencyBRL, formatMesaLabel } from "@/features/mesa/format";
import type {
  FechamentoDetalheRealtime,
  MeioPagamentoCaixa,
  MesaOperacional,
  PedidoResumoCaixa,
  SessaoOperacional,
} from "../types";

const MEIOS_PAGAMENTO: Array<{
  id: MeioPagamentoCaixa;
  label: string;
  icon: typeof CreditCard;
}> = [
  { id: "pix", label: "Pix", icon: QrCode },
  { id: "credito", label: "Crédito", icon: CreditCard },
  { id: "debito", label: "Débito", icon: CreditCard },
  { id: "dinheiro", label: "Dinheiro", icon: Banknote },
];

export interface ItemComandaCaixa {
  id: string;
  produto_nome: string;
  quantidade: number;
  subtotal: number;
  cliente_nome_opcional: string | null;
  pago: boolean;
  pagador_nome?: string | null;
}

interface PagamentoParcialCardProps {
  mesa: MesaOperacional | undefined;
  sessao: SessaoOperacional;
  pedidosSessao: PedidoResumoCaixa[];
  detalheBroadcast?: FechamentoDetalheRealtime;
  onParcialSuccess: (info: {
    mesaId: string;
    sessaoId: string;
    valorRecebido: number;
    tudoPago: boolean;
    mesaLiberada: boolean;
    itensRestantesCount: number;
    saldoRestante: number;
  }) => void;
  onEncerrarMesaTotal: () => void;
  onCloseCard?: () => void;
}

export function PagamentoParcialCard({
  mesa,
  sessao,
  pedidosSessao,
  detalheBroadcast,
  onParcialSuccess,
  onEncerrarMesaTotal,
  onCloseCard,
}: PagamentoParcialCardProps) {
  const todosItens = useMemo<ItemComandaCaixa[]>(
    () =>
      pedidosSessao.flatMap((pedido) =>
        pedido.itens.map((item) => ({
          id: item.id,
          produto_nome: item.produto_nome,
          quantidade: item.quantidade,
          subtotal: item.subtotal,
          cliente_nome_opcional: pedido.cliente_nome_opcional,
          pago: Boolean(item.pago),
          pagador_nome: item.pagador_nome ?? null,
        }))
      ),
    [pedidosSessao]
  );

  const itensEmAberto = useMemo(
    () => todosItens.filter((item) => !item.pago),
    [todosItens]
  );

  const itensJaPagos = useMemo(
    () => todosItens.filter((item) => item.pago),
    [todosItens]
  );

  const initialSelectedIds = useMemo(() => {
    const broadcastIds =
      detalheBroadcast?.itensSelecionados?.map((i) => i.pedidoItemId) ?? [];
    const dbIds = sessao.solicitacao_fechamento?.itens_ids ?? [];
    const merged = broadcastIds.length > 0 ? broadcastIds : dbIds;
    const validOpenIds = new Set(itensEmAberto.map((i) => i.id));
    return merged.filter((id) => validOpenIds.has(id));
  }, [
    detalheBroadcast?.itensSelecionados,
    itensEmAberto,
    sessao.solicitacao_fechamento?.itens_ids,
  ]);

  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [pagadorNome, setPagadorNome] = useState<string>(
    detalheBroadcast?.pagadorNome ??
      sessao.solicitacao_fechamento?.pagador_nome ??
      ""
  );
  const [meioPagamento, setMeioPagamento] =
    useState<MeioPagamentoCaixa>("pix");
  const [submitting, setSubmitting] = useState(false);
  const [tudoPagoPrompt, setTudoPagoPrompt] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIds(initialSelectedIds);
  }, [initialSelectedIds]);

  useEffect(() => {
    const nextNome =
      detalheBroadcast?.pagadorNome ??
      sessao.solicitacao_fechamento?.pagador_nome ??
      "";
    if (nextNome) setPagadorNome(nextNome);
  }, [
    detalheBroadcast?.pagadorNome,
    sessao.solicitacao_fechamento?.pagador_nome,
  ]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const itensParaPagarAgora = useMemo(
    () => itensEmAberto.filter((item) => selectedSet.has(item.id)),
    [itensEmAberto, selectedSet]
  );

  const itensFicaraoEmAberto = useMemo(
    () => itensEmAberto.filter((item) => !selectedSet.has(item.id)),
    [itensEmAberto, selectedSet]
  );

  const totalReceberAgora = useMemo(
    () =>
      Number(
        itensParaPagarAgora
          .reduce((acc, item) => acc + item.subtotal, 0)
          .toFixed(2)
      ),
    [itensParaPagarAgora]
  );

  const saldoRemanescente = useMemo(
    () =>
      Number(
        itensFicaraoEmAberto
          .reduce((acc, item) => acc + item.subtotal, 0)
          .toFixed(2)
      ),
    [itensFicaraoEmAberto]
  );

  const totalJaPagoAntes = useMemo(
    () =>
      Number(
        itensJaPagos.reduce((acc, item) => acc + item.subtotal, 0).toFixed(2)
      ),
    [itensJaPagos]
  );

  const toggleItem = (itemId: string) => {
    setSelectedIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId]
    );
  };

  const handleConfirmarRecebimentoParcial = async () => {
    if (selectedIds.length === 0) {
      setErrorMessage("Selecione ao menos 1 item em aberto para receber.");
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/caixa/receber-parcial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          mesaId: sessao.mesa_id,
          sessaoMesaId: sessao.id,
          itensIds: selectedIds,
          meioPagamento,
          pagadorNome: pagadorNome.trim() || null,
          encerrarSeZerar: false,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
          parcial: boolean;
          tudoPago: boolean;
          mesaLiberada: boolean;
          valorRecebido: number;
          itensPagosCount: number;
          itensRestantesCount: number;
          saldoRestante: number;
        };
      };

      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMessage(
          payload.error ?? "Erro ao confirmar recebimento parcial."
        );
        return;
      }

      if (payload.data.tudoPago && !payload.data.mesaLiberada) {
        setTudoPagoPrompt(true);
      }

      onParcialSuccess({
        mesaId: sessao.mesa_id,
        sessaoId: sessao.id,
        valorRecebido: payload.data.valorRecebido,
        tudoPago: payload.data.tudoPago,
        mesaLiberada: payload.data.mesaLiberada,
        itensRestantesCount: payload.data.itensRestantesCount,
        saldoRestante: payload.data.saldoRestante,
      });
    } catch {
      setErrorMessage("Falha de conexão ao registrar pagamento parcial.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmarEncerramentoTotalAposPagamento = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/mesa/fechar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          mesaId: sessao.mesa_id,
          sessaoMesaId: sessao.id,
          meioPagamentoCaixa: meioPagamento,
          modoFechamento: "por_itens",
          valorBase: 0,
          ajusteGerencial: 0,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setErrorMessage(payload.error ?? "Erro ao liberar a mesa.");
        return;
      }
      onParcialSuccess({
        mesaId: sessao.mesa_id,
        sessaoId: sessao.id,
        valorRecebido: 0,
        tudoPago: true,
        mesaLiberada: true,
        itensRestantesCount: 0,
        saldoRestante: 0,
      });
    } catch {
      setErrorMessage("Falha de conexão ao encerrar mesa.");
    } finally {
      setSubmitting(false);
    }
  };

  const mesaLabel = mesa ? formatMesaLabel(mesa.numero_identificador) : "Mesa —";

  return (
    <article className="col-span-full rounded-2xl border border-amber-500/50 bg-[#111827] p-5 shadow-lg shadow-amber-500/5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              <Split className="h-3 w-3" />
              <span>Solicitação de Pagamento Parcial</span>
            </span>
            {pagadorNome.trim() ? (
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                Pagador: {pagadorNome.trim()}
              </span>
            ) : null}
          </div>
          <h3 className="mt-2 text-lg font-bold text-white">
            {mesaLabel} — Divisão por Itens
          </h3>
          {totalJaPagoAntes > 0 ? (
            <p className="mt-0.5 text-xs font-medium text-emerald-400">
              ✓ Já pago anteriormente nesta sessão:{" "}
              {formatCurrencyBRL(totalJaPagoAntes)} ({itensJaPagos.length} itens)
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onEncerrarMesaTotal}
            className="rounded-xl border border-slate-700 bg-[#090E1A] px-3 py-2 text-xs font-semibold text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300"
          >
            Fechar Tudo / Integral
          </button>
          {onCloseCard ? (
            <button
              type="button"
              onClick={onCloseCard}
              className="rounded-xl border border-slate-800 bg-[#090E1A] px-3 py-2 text-xs font-semibold text-slate-400 hover:text-white"
            >
              Ocultar
            </button>
          ) : null}
        </div>
      </div>

      {tudoPagoPrompt || itensEmAberto.length === 0 ? (
        <div className="mt-4 space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>
              100% dos itens desta comanda já estão quitados! Deseja encerrar a
              mesa e liberá-la para o próximo cliente?
            </span>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirmarEncerramentoTotalAposPagamento()}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            <DoorOpen className="h-4 w-4" />
            <span>
              {submitting
                ? "Liberando mesa..."
                : "Encerrar Sessão e Liberar Mesa Agora"}
            </span>
          </button>
        </div>
      ) : (
        <>
          {/* Dois Blocos: Pagar Agora vs Ficará em Aberto */}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {/* Bloco 1: Itens Selecionados para Pagamento Agora */}
            <div className="flex flex-col justify-between rounded-xl border border-emerald-500/35 bg-[#090E1A] p-4">
              <div>
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Itens Selecionados p/ Pagar Agora (
                    {itensParaPagarAgora.length})
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.length === itensEmAberto.length
                          ? []
                          : itensEmAberto.map((i) => i.id)
                      )
                    }
                    className="text-[11px] font-semibold text-cyan-400 hover:underline"
                  >
                    {selectedIds.length === itensEmAberto.length
                      ? "Desmarcar todos"
                      : "Marcar todos"}
                  </button>
                </div>

                <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                  {itensEmAberto.map((item) => {
                    const checked = selectedSet.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleItem(item.id)}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          checked
                            ? "border-emerald-500/60 bg-emerald-500/10 text-white"
                            : "border-slate-800 bg-[#111827]/70 text-slate-400 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? "border-emerald-400 bg-emerald-400 text-slate-950"
                                : "border-slate-600"
                            }`}
                          >
                            {checked ? <Check className="h-3 w-3" /> : null}
                          </span>
                          <span className="truncate font-medium">
                            {item.quantidade}x {item.produto_nome}
                          </span>
                        </div>
                        <span className="shrink-0 font-semibold">
                          {formatCurrencyBRL(item.subtotal)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                <span className="text-xs font-medium text-slate-300">
                  Total a Receber Agora
                </span>
                <span className="text-xl font-bold text-emerald-400">
                  {formatCurrencyBRL(totalReceberAgora)}
                </span>
              </div>
            </div>

            {/* Bloco 2: Itens que Ficarão em Aberto na Mesa */}
            <div className="flex flex-col justify-between rounded-xl border border-amber-500/30 bg-[#090E1A] p-4">
              <div>
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Ficarão em Aberto na Mesa ({itensFicaraoEmAberto.length})
                  </p>
                  <span className="text-[11px] text-slate-400">
                    Mesa continua ocupada
                  </span>
                </div>

                {itensFicaraoEmAberto.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Todos os itens em aberto estão selecionados para quitação
                    agora.
                  </p>
                ) : (
                  <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                    {itensFicaraoEmAberto.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#111827]/50 px-3 py-2 text-xs text-slate-300"
                      >
                        <span className="truncate">
                          {item.quantidade}x {item.produto_nome}
                        </span>
                        <span className="shrink-0 font-semibold text-amber-200">
                          {formatCurrencyBRL(item.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                <span className="text-xs font-medium text-slate-300">
                  Saldo Remanescente da Mesa
                </span>
                <span className="text-xl font-bold text-amber-300">
                  {formatCurrencyBRL(saldoRemanescente)}
                </span>
              </div>
            </div>
          </div>

          {errorMessage ? (
            <p className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
              {errorMessage}
            </p>
          ) : null}

          {/* Pagador, Meio de Pagamento e Confirmação */}
          <div className="mt-4 grid gap-3 border-t border-slate-800 pt-4 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-3">
              <label
                htmlFor={`pagador-${sessao.id}`}
                className="block text-[11px] font-medium text-slate-300"
              >
                Pagador (opcional)
              </label>
              <input
                id={`pagador-${sessao.id}`}
                type="text"
                maxLength={60}
                value={pagadorNome}
                onChange={(e) => setPagadorNome(e.target.value)}
                placeholder="Ex: João"
                className="mt-1 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="lg:col-span-5">
              <p className="mb-1 text-[11px] font-medium text-slate-300">
                Meio de Pagamento Presencial
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {MEIOS_PAGAMENTO.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMeioPagamento(id)}
                    className={`flex h-11 items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors ${
                      meioPagamento === id
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                        : "border-slate-800 bg-[#090E1A] text-slate-300"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4">
              <button
                type="button"
                disabled={submitting || selectedIds.length === 0}
                onClick={() => void handleConfirmarRecebimentoParcial()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {submitting
                    ? "Registrando pagamento..."
                    : `Confirmar Recebimento Parcial (${formatCurrencyBRL(
                        totalReceberAgora
                      )})`}
                </span>
              </button>
            </div>
          </div>
        </>
      )}
    </article>
  );
}
