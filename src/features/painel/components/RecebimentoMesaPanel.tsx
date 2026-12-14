"use client";

import {
  Banknote,
  BellRing,
  Check,
  CheckCircle2,
  CreditCard,
  DoorOpen,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Split,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  formatCurrencyBRL,
  formatMesaLabel,
  getSaldoAbertoItem,
  getValorPagoItem,
} from "@/features/mesa/format";
import type {
  FechamentoDetalheRealtime,
  MeioPagamentoCaixa,
  MesaOperacional,
  ModoFechamentoConta,
  PagamentoSessaoResumo,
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

const MODO_SOLICITADO_LABEL: Record<ModoFechamentoConta, string> = {
  por_itens: "Divisão por Itens",
  igualitario: "Divisão por Pessoas",
  integral: "Conta Integral",
};

interface RecebimentoMesaPanelProps {
  mesa: MesaOperacional | undefined;
  sessao: SessaoOperacional;
  pedidosSessao: PedidoResumoCaixa[];
  pagamentosSessao: PagamentoSessaoResumo[];
  detalheBroadcast?: FechamentoDetalheRealtime;
  isModal?: boolean;
  onClose?: () => void;
  onRecebimentoConcluido: (info: {
    mesaId: string;
    sessaoId: string;
    valorRecebido: number;
    tudoPago: boolean;
    mesaLiberada: boolean;
    saldoRestante: number;
  }) => void;
}

export function RecebimentoMesaPanel({
  mesa,
  sessao,
  pedidosSessao,
  pagamentosSessao,
  detalheBroadcast,
  isModal = false,
  onClose,
  onRecebimentoConcluido,
}: RecebimentoMesaPanelProps) {
  const solicitacaoDb = sessao.solicitacao_fechamento;
  const modoSolicitado: ModoFechamentoConta | null =
    detalheBroadcast?.modoFechamento ??
    solicitacaoDb?.modo ??
    (mesa?.status === "fechamento_solicitado"
      ? sessao.modo_fechamento ?? "integral"
      : null);

  const pagadorSolicitado =
    detalheBroadcast?.pagadorNome ?? solicitacaoDb?.pagador_nome ?? "";
  const qtdPessoasSolicitada =
    detalheBroadcast?.qtdPessoasDivisao ??
    solicitacaoDb?.qtd_pessoas ??
    sessao.qtd_pessoas_divisao ??
    2;
  const qtdPessoasItensSolicitada =
    modoSolicitado === "por_itens"
      ? Math.max(
          1,
          Math.min(
            20,
            detalheBroadcast?.qtdPessoasDivisao ??
              solicitacaoDb?.qtd_pessoas ??
              sessao.qtd_pessoas_divisao ??
              1
          )
        )
      : 1;

  const itensComanda = useMemo(
    () =>
      pedidosSessao.flatMap((pedido) =>
        pedido.itens.map((item) => {
          const valorPago = getValorPagoItem(item);
          const saldoAberto = getSaldoAbertoItem(item);
          return {
            id: item.id,
            produto_nome: item.produto_nome,
            quantidade: item.quantidade,
            subtotal: item.subtotal,
            valor_pago: valorPago,
            saldo_aberto: saldoAberto,
            adicionais: item.adicionais ?? [],
            observacao: item.observacao,
            cliente_nome_opcional: pedido.cliente_nome_opcional,
            pago: Boolean(item.pago) || saldoAberto <= 0.01,
            pagador_nome: item.pagador_nome ?? null,
          };
        })
      ),
    [pedidosSessao]
  );

  const itensEmAberto = useMemo(
    () => itensComanda.filter((i) => i.saldo_aberto > 0.01),
    [itensComanda]
  );

  const totalBrutoNaoPago = useMemo(
    () =>
      Number(
        itensEmAberto.reduce((acc, i) => acc + i.saldo_aberto, 0).toFixed(2)
      ),
    [itensEmAberto]
  );

  const totalPagoPorItens = useMemo(
    () =>
      Number(
        itensComanda
          .reduce((acc, i) => acc + i.valor_pago, 0)
          .toFixed(2)
      ),
    [itensComanda]
  );

  const totalPagoPorValor = useMemo(
    () =>
      Number(
        pagamentosSessao
          .filter((p) => p.tipo === "parcial_valor")
          .reduce((acc, p) => acc + Number(p.valor_recebido ?? 0), 0)
          .toFixed(2)
      ),
    [pagamentosSessao]
  );

  const saldoEmAberto = useMemo(
    () =>
      Math.max(
        0,
        Number((totalBrutoNaoPago - totalPagoPorValor).toFixed(2))
      ),
    [totalBrutoNaoPago, totalPagoPorValor]
  );

  const totalJaPago = Number((totalPagoPorItens + totalPagoPorValor).toFixed(2));

  const initialTab: ModoFechamentoConta = modoSolicitado ?? "integral";
  const [abaAtiva, setAbaAtiva] = useState<ModoFechamentoConta>(initialTab);

  const initialSelectedIds = useMemo(() => {
    const validOpenIds = new Set(itensEmAberto.map((i) => i.id));
    if (modoSolicitado === "por_itens") {
      const broadcastIds =
        detalheBroadcast?.itensSelecionados?.map((i) => i.pedidoItemId) ?? [];
      const dbIds = solicitacaoDb?.itens_ids ?? [];
      const chosen = broadcastIds.length > 0 ? broadcastIds : dbIds;
      const filtered = chosen.filter((id) => validOpenIds.has(id));
      if (filtered.length > 0) return filtered;
    }
    if (modoSolicitado === "integral") {
      return itensEmAberto.map((i) => i.id);
    }
    return [];
  }, [
    detalheBroadcast?.itensSelecionados,
    itensEmAberto,
    modoSolicitado,
    solicitacaoDb?.itens_ids,
  ]);

  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [qtdPessoas, setQtdPessoas] = useState<number>(
    Math.max(2, qtdPessoasSolicitada)
  );
  const [qtdPessoasItens, setQtdPessoasItens] = useState<number>(
    qtdPessoasItensSolicitada
  );
  const [pagadorNome, setPagadorNome] = useState<string>(pagadorSolicitado);
  const [meioPagamento, setMeioPagamento] =
    useState<MeioPagamentoCaixa>("pix");
  const [ajusteGerencialStr, setAjusteGerencialStr] = useState("0");
  const [submitting, setSubmitting] = useState(false);
  const [tudoPagoPrompt, setTudoPagoPrompt] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (modoSolicitado) {
      setAbaAtiva(modoSolicitado);
    }
  }, [modoSolicitado]);

  useEffect(() => {
    setSelectedIds(initialSelectedIds);
  }, [initialSelectedIds]);

  useEffect(() => {
    if (qtdPessoasSolicitada >= 2) {
      setQtdPessoas(qtdPessoasSolicitada);
    }
  }, [qtdPessoasSolicitada]);

  useEffect(() => {
    if (modoSolicitado === "por_itens") {
      setQtdPessoasItens(qtdPessoasItensSolicitada);
    }
  }, [modoSolicitado, qtdPessoasItensSolicitada]);

  useEffect(() => {
    if (pagadorSolicitado) {
      setPagadorNome(pagadorSolicitado);
    }
  }, [pagadorSolicitado]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const itensSelecionados = useMemo(
    () => itensEmAberto.filter((item) => selectedSet.has(item.id)),
    [itensEmAberto, selectedSet]
  );

  const itensRestantesNaoSelecionados = useMemo(
    () => itensEmAberto.filter((item) => !selectedSet.has(item.id)),
    [itensEmAberto, selectedSet]
  );

  const valorItensSelecionados = useMemo(
    () =>
      Number(
        itensSelecionados.reduce((acc, i) => acc + i.saldo_aberto, 0).toFixed(2)
      ),
    [itensSelecionados]
  );

  const valorCobrarPorItens = useMemo(() => {
    if (qtdPessoasItens <= 1) return valorItensSelecionados;
    return Number((valorItensSelecionados / qtdPessoasItens).toFixed(2));
  }, [qtdPessoasItens, valorItensSelecionados]);

  const saldoAposSelecao = useMemo(
    () =>
      Math.max(
        0,
        Number((saldoEmAberto - valorCobrarPorItens).toFixed(2))
      ),
    [saldoEmAberto, valorCobrarPorItens]
  );

  const cotaPorPessoa = useMemo(() => {
    if (qtdPessoas <= 0) return saldoEmAberto;
    return Number((saldoEmAberto / qtdPessoas).toFixed(2));
  }, [qtdPessoas, saldoEmAberto]);

  const ajusteNumerico = useMemo(() => {
    const parsed = Number(ajusteGerencialStr.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : 0;
  }, [ajusteGerencialStr]);

  const totalIntegralFinal = Math.max(
    0,
    Number((saldoEmAberto + ajusteNumerico).toFixed(2))
  );

  const toggleItem = (itemId: string) => {
    setSelectedIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId]
    );
  };

  const handleConfirmarPorItens = async () => {
    if (selectedIds.length === 0) {
      setErrorMessage("Selecione ao menos 1 item para cobrar agora.");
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
          tipo: "parcial_itens",
          itensIds: selectedIds,
          qtdPessoasDivisao: qtdPessoasItens,
          valorRecebido: valorCobrarPorItens,
          meioPagamento,
          pagadorNome: pagadorNome.trim() || null,
          encerrarSeZerar: true,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
          valorRecebido: number;
          tudoPago: boolean;
          mesaLiberada: boolean;
          saldoRestante: number;
        };
      };
      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMessage(payload.error ?? "Erro ao registrar recebimento.");
        return;
      }
      if (payload.data.tudoPago && !payload.data.mesaLiberada) {
        setTudoPagoPrompt(true);
      }
      onRecebimentoConcluido({
        mesaId: sessao.mesa_id,
        sessaoId: sessao.id,
        ...payload.data,
      });
    } catch {
      setErrorMessage("Falha de conexão ao receber por itens.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmarCotaPessoa = async () => {
    if (cotaPorPessoa <= 0 || saldoEmAberto <= 0) {
      setErrorMessage("Não há saldo restante em aberto para dividir.");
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
          tipo: "parcial_valor",
          valorRecebido: cotaPorPessoa,
          meioPagamento,
          pagadorNome: pagadorNome.trim() || `Cota (1/${qtdPessoas})`,
          encerrarSeZerar: true,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
          valorRecebido: number;
          tudoPago: boolean;
          mesaLiberada: boolean;
          saldoRestante: number;
        };
      };
      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMessage(payload.error ?? "Erro ao registrar cota.");
        return;
      }
      if (payload.data.tudoPago && !payload.data.mesaLiberada) {
        setTudoPagoPrompt(true);
      }
      onRecebimentoConcluido({
        mesaId: sessao.mesa_id,
        sessaoId: sessao.id,
        ...payload.data,
      });
    } catch {
      setErrorMessage("Falha de conexão ao registrar cota por pessoa.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmarIntegral = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/mesa/fechar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          mesaId: sessao.mesa_id,
          sessaoMesaId: sessao.id,
          meioPagamentoCaixa: meioPagamento,
          modoFechamento: abaAtiva,
          qtdPessoasDivisao: abaAtiva === "igualitario" ? qtdPessoas : undefined,
          valorBase: saldoEmAberto,
          ajusteGerencial: ajusteNumerico,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: { valorFinal: number };
      };
      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMessage(payload.error ?? "Erro ao fechar conta da mesa.");
        return;
      }
      onRecebimentoConcluido({
        mesaId: sessao.mesa_id,
        sessaoId: sessao.id,
        valorRecebido: payload.data.valorFinal,
        tudoPago: true,
        mesaLiberada: true,
        saldoRestante: 0,
      });
    } catch {
      setErrorMessage("Falha de comunicação ao fechar conta da mesa.");
    } finally {
      setSubmitting(false);
    }
  };

  const mesaLabel = mesa ? formatMesaLabel(mesa.numero_identificador) : "Mesa —";

  return (
    <article
      className={`flex flex-col rounded-2xl border bg-[#111827] ${
        isModal
          ? "max-h-[92vh] w-full max-w-3xl overflow-hidden border-slate-800 shadow-2xl"
          : "col-span-full border-cyan-500/45 p-5 shadow-lg shadow-cyan-500/5"
      }`}
    >
      {/* Header */}
      <header
        className={`flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 ${
          isModal ? "bg-[#090E1A] px-5 py-4" : "pb-4"
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {modoSolicitado ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/15 px-3 py-0.5 text-[11px] font-semibold text-cyan-300">
                <BellRing className="h-3 w-3" />
                <span>
                  Solicitado pelo Cliente na Mesa • Modo:{" "}
                  {MODO_SOLICITADO_LABEL[modoSolicitado]}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#090E1A] px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                Cobrança Direta no Caixa
              </span>
            )}
            {pagadorSolicitado ? (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                Pagador: {pagadorSolicitado}
              </span>
            ) : null}
          </div>

          <h3 className="mt-2 text-lg font-bold text-white">
            {mesaLabel} • Frente de Caixa
          </h3>

          {pagamentosSessao.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-emerald-400">
                ✓ Já pago: {formatCurrencyBRL(totalJaPago)}
              </span>
              {pagamentosSessao.map((p) => (
                <span
                  key={p.id}
                  className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300"
                >
                  {p.meio_pagamento.toUpperCase()}{" "}
                  {formatCurrencyBRL(p.valor_recebido)}
                  {p.pagador_nome ? ` (${p.pagador_nome})` : ""}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-[11px] text-slate-400">Saldo em aberto</p>
            <p className="text-xl font-bold text-emerald-400">
              {formatCurrencyBRL(saldoEmAberto)}
            </p>
          </div>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel de cobrança"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </header>

      {/* Corpo com scroll no modo modal */}
      <div className={isModal ? "flex-1 space-y-4 overflow-y-auto p-5" : "mt-4 space-y-4"}>
        {/* Seletor Interativo de 3 Abas */}
        <div
          role="tablist"
          aria-label="Modo de cobrança da mesa"
          className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-[#090E1A] p-1.5 sm:grid-cols-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === "por_itens"}
            onClick={() => setAbaAtiva("por_itens")}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
              abaAtiva === "por_itens"
                ? "bg-amber-500 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Split className="h-3.5 w-3.5" />
            <span>Por Itens Selecionados</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === "igualitario"}
            onClick={() => setAbaAtiva("igualitario")}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
              abaAtiva === "igualitario"
                ? "bg-cyan-500 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Dividir por Pessoas</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === "integral"}
            onClick={() => setAbaAtiva("integral")}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
              abaAtiva === "integral"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            <span>Conta Integral (100%)</span>
          </button>
        </div>

        {/* Alerta caso 100% já esteja pago */}
        {tudoPagoPrompt || saldoEmAberto <= 0.01 ? (
          <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>
                100% do saldo desta comanda está quitado! Encerrar a sessão e
                liberar {mesaLabel} agora?
              </span>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirmarIntegral()}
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
            {/* ABA 1: POR ITENS SELECIONADOS */}
            {abaAtiva === "por_itens" ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="flex flex-col justify-between rounded-xl border border-emerald-500/35 bg-[#090E1A] p-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                        Itens p/ Pagar Agora ({itensSelecionados.length})
                      </p>
                      <div className="flex items-center gap-2 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedIds(itensEmAberto.map((i) => i.id))
                          }
                          className="text-emerald-400 hover:underline"
                        >
                          Marcar Todos
                        </button>
                        <span className="text-slate-600">•</span>
                        <button
                          type="button"
                          onClick={() => setSelectedIds([])}
                          className="text-slate-400 hover:text-white hover:underline"
                        >
                          Limpar Seleção
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                      {itensEmAberto.map((item) => {
                        const checked = selectedSet.has(item.id);
                        const hasParcial = item.valor_pago > 0.01;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleItem(item.id)}
                            className={`flex w-full items-start justify-between gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                              checked
                                ? "border-emerald-500/60 bg-emerald-500/10 text-white"
                                : "border-slate-800 bg-[#111827]/70 text-slate-400 hover:border-slate-700"
                            }`}
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              <span
                                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                  checked
                                    ? "border-emerald-400 bg-emerald-400 text-slate-950"
                                    : "border-slate-600"
                                }`}
                              >
                                {checked ? <Check className="h-3 w-3" /> : null}
                              </span>
                              <div className="min-w-0">
                                <p className="font-medium">
                                  {item.quantidade}x {item.produto_nome}
                                </p>
                                {hasParcial ? (
                                  <p className="mt-0.5 inline-block rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                                    Já pago: {formatCurrencyBRL(item.valor_pago)} • Resta:{" "}
                                    {formatCurrencyBRL(item.saldo_aberto)}
                                  </p>
                                ) : null}
                                {item.adicionais.length > 0 ? (
                                  <p className="text-[11px] text-slate-400">
                                    + {item.adicionais.join(", ")}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <span className="font-semibold">
                                {formatCurrencyBRL(item.saldo_aberto)}
                              </span>
                              {hasParcial ? (
                                <p className="text-[10px] text-slate-500">
                                  de {formatCurrencyBRL(item.subtotal)}
                                </p>
                              ) : null}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#111827]/80 px-3 py-2">
                      <div>
                        <p className="text-[11px] font-semibold text-slate-200">
                          Dividir itens selecionados por:
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {qtdPessoasItens === 1
                            ? "Cobrança integral dos itens marcados"
                            : `Cobrando 1 de ${qtdPessoasItens} pessoas`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Diminuir pessoas dos itens selecionados"
                          onClick={() =>
                            setQtdPessoasItens((n) => Math.max(1, n - 1))
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#090E1A] text-white"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={qtdPessoasItens}
                          aria-label="Pessoas dividindo os itens selecionados"
                          onChange={(e) => {
                            const v = Math.floor(Number(e.target.value));
                            if (Number.isFinite(v)) {
                              setQtdPessoasItens(Math.max(1, Math.min(20, v)));
                            }
                          }}
                          className="h-8 w-12 rounded-lg border border-slate-700 bg-[#090E1A] text-center text-xs font-bold text-white focus:border-emerald-500 focus:outline-none"
                        />
                        <span className="text-[11px] text-slate-400">
                          {qtdPessoasItens === 1 ? "pessoa" : "pessoas"}
                        </span>
                        <button
                          type="button"
                          aria-label="Aumentar pessoas dos itens selecionados"
                          onClick={() =>
                            setQtdPessoasItens((n) => Math.min(20, n + 1))
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-3">
                    {qtdPessoasItens > 1 ? (
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          Itens Selecionados ({itensSelecionados.length}{" "}
                          {itensSelecionados.length === 1 ? "item" : "itens"})
                        </span>
                        <span className="font-semibold text-slate-200">
                          {formatCurrencyBRL(valorItensSelecionados)} (÷{" "}
                          {qtdPessoasItens})
                        </span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-200">
                        {qtdPessoasItens > 1
                          ? `Valor a Cobrar Agora (1/${qtdPessoasItens})`
                          : "Valor a Cobrar Agora"}
                      </span>
                      <span className="text-xl font-bold text-emerald-400">
                        {formatCurrencyBRL(valorCobrarPorItens)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-amber-500/30 bg-[#090E1A] p-4">
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Ficarão em Aberto ({itensRestantesNaoSelecionados.length})
                      </p>
                      <span className="text-[11px] text-slate-400">
                        {saldoAposSelecao > 0.01
                          ? "Mesa segue ocupada"
                          : "Quitará a mesa"}
                      </span>
                    </div>

                    {qtdPessoasItens > 1 && valorItensSelecionados > 0 ? (
                      <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-950/20 px-3 py-2 text-[11px] text-amber-200">
                        Restante dos itens divididos (
                        {qtdPessoasItens - 1}/{qtdPessoasItens}):{" "}
                        <strong>
                          {formatCurrencyBRL(
                            Math.max(
                              0,
                              valorItensSelecionados - valorCobrarPorItens
                            )
                          )}
                        </strong>{" "}
                        continuará em aberto nos respectivos itens.
                      </div>
                    ) : null}

                    {itensRestantesNaoSelecionados.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        {qtdPessoasItens > 1
                          ? "Todos os itens em aberto estão no grupo dividido; os demais pagadores continuarão em aberto na mesa."
                          : "Todos os itens em aberto estão selecionados para cobrança agora."}
                      </p>
                    ) : (
                      <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                        {itensRestantesNaoSelecionados.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#111827]/50 px-3 py-2 text-xs text-slate-300"
                          >
                            <span className="truncate">
                              {item.quantidade}x {item.produto_nome}
                            </span>
                            <span className="shrink-0 font-semibold text-amber-200">
                              {formatCurrencyBRL(item.saldo_aberto)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                    <span className="text-xs font-medium text-slate-300">
                      Saldo que Permanecerá em Aberto
                    </span>
                    <span className="text-xl font-bold text-amber-300">
                      {formatCurrencyBRL(saldoAposSelecao)}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}

            {/* ABA 2: DIVIDIR POR PESSOAS */}
            {abaAtiva === "igualitario" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-cyan-500/35 bg-[#090E1A] p-4 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                    Divisão Igualitária na Mesa
                  </p>
                  <div className="mt-4 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      aria-label="Diminuir número de pessoas"
                      onClick={() => setQtdPessoas((n) => Math.max(2, n - 1))}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-[#111827] text-white"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <div className="flex flex-col items-center">
                      <input
                        type="number"
                        min={2}
                        max={30}
                        value={qtdPessoas}
                        aria-label="Quantidade de pessoas"
                        onChange={(e) => {
                          const v = Math.floor(Number(e.target.value));
                          if (Number.isFinite(v)) {
                            setQtdPessoas(Math.max(2, Math.min(30, v)));
                          }
                        }}
                        className="h-11 w-20 rounded-xl border border-slate-700 bg-[#111827] text-center text-lg font-bold text-white focus:border-cyan-500 focus:outline-none"
                      />
                      <span className="mt-1 text-[11px] text-slate-400">
                        pessoas
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Aumentar número de pessoas"
                      onClick={() => setQtdPessoas((n) => Math.min(30, n + 1))}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#090E1A] p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Saldo Total em Aberto</span>
                    <span className="font-semibold text-white">
                      {formatCurrencyBRL(saldoEmAberto)}
                    </span>
                  </div>
                  <div className="my-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
                    <p className="text-[11px] text-emerald-200">
                      Valor por Pessoa (1 de {qtdPessoas})
                    </p>
                    <p className="mt-0.5 text-2xl font-bold text-emerald-400">
                      {formatCurrencyBRL(cotaPorPessoa)}
                    </p>
                  </div>
                  <p className="text-[11px] text-amber-300">
                    Saldo após esta cota:{" "}
                    <strong>
                      {formatCurrencyBRL(
                        Math.max(0, saldoEmAberto - cotaPorPessoa)
                      )}
                    </strong>
                  </p>
                </div>
              </div>
            ) : null}

            {/* ABA 3: CONTA INTEGRAL (100%) */}
            {abaAtiva === "integral" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-[#090E1A] p-4">
                  <label
                    htmlFor={`ajuste-integral-${sessao.id}`}
                    className="block text-xs font-medium text-slate-300"
                  >
                    Desconto (-) ou Acréscimo (+) gerencial em R$
                  </label>
                  <input
                    id={`ajuste-integral-${sessao.id}`}
                    type="text"
                    inputMode="decimal"
                    value={ajusteGerencialStr}
                    onChange={(e) => setAjusteGerencialStr(e.target.value)}
                    placeholder="Ex: -10.00 ou 15.00"
                    className="mt-2 h-11 w-full rounded-xl border border-slate-800 bg-[#111827] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                  <p className="mt-2 text-[11px] text-slate-400">
                    Quita 100% do saldo em aberto, encerra a sessão e libera{" "}
                    {mesaLabel} para o próximo cliente.
                  </p>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-emerald-500/35 bg-[#090E1A] p-4">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-400">
                      <span>Saldo restante da comanda</span>
                      <span>{formatCurrencyBRL(saldoEmAberto)}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Ajuste gerencial</span>
                      <span>{formatCurrencyBRL(ajusteNumerico)}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
                    <span className="text-xs font-semibold text-white">
                      Total Integral a Receber
                    </span>
                    <span className="text-2xl font-bold text-emerald-400">
                      {formatCurrencyBRL(totalIntegralFinal)}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}

            {errorMessage ? (
              <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
                {errorMessage}
              </p>
            ) : null}

            {/* Rodapé Operacional Comum: Pagador + Meio de Pagamento + Botão Principal */}
            <div className="grid gap-3 border-t border-slate-800 pt-4 lg:grid-cols-12 lg:items-end">
              {abaAtiva !== "integral" ? (
                <div className="lg:col-span-3">
                  <label
                    htmlFor={`pagador-painel-${sessao.id}`}
                    className="block text-[11px] font-medium text-slate-300"
                  >
                    Pagador (opcional)
                  </label>
                  <input
                    id={`pagador-painel-${sessao.id}`}
                    type="text"
                    maxLength={60}
                    value={pagadorNome}
                    onChange={(e) => setPagadorNome(e.target.value)}
                    placeholder="Ex: João"
                    className="mt-1 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              ) : null}

              <div
                className={
                  abaAtiva !== "integral" ? "lg:col-span-5" : "lg:col-span-7"
                }
              >
                <p className="mb-1 text-[11px] font-medium text-slate-300">
                  Meio de Pagamento Presencial (Maquininha / Balcão)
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

              <div
                className={
                  abaAtiva !== "integral" ? "lg:col-span-4" : "lg:col-span-5"
                }
              >
                {abaAtiva === "por_itens" ? (
                  <button
                    type="button"
                    disabled={submitting || selectedIds.length === 0}
                    onClick={() => void handleConfirmarPorItens()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {submitting
                        ? "Registrando..."
                        : `Receber Itens (${formatCurrencyBRL(
                            valorCobrarPorItens
                          )})`}
                    </span>
                  </button>
                ) : abaAtiva === "igualitario" ? (
                  <button
                    type="button"
                    disabled={submitting || cotaPorPessoa <= 0}
                    onClick={() => void handleConfirmarCotaPessoa()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <Users className="h-4 w-4" />
                    <span>
                      {submitting
                        ? "Registrando..."
                        : `Receber 1 Cota (${formatCurrencyBRL(cotaPorPessoa)})`}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleConfirmarIntegral()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {submitting
                        ? "Encerrando comanda..."
                        : `Confirmar Pagamento & Fechar Mesa (${formatCurrencyBRL(
                            totalIntegralFinal
                          )})`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
