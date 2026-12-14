"use client";

import {
  BellRing,
  CheckCircle2,
  Lock,
  Receipt,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  formatCurrencyBRL,
  formatMesaLabel,
  getSaldoAbertoItem,
  getValorPagoItem,
} from "@/features/mesa/format";
import { createClient } from "@/lib/supabase/client";
import { useAlertSound } from "../hooks/use-alert-sound";
import type {
  CaixaBootstrapData,
  ChamadoOperacional,
  FechamentoDetalheRealtime,
  MesaOperacional,
  PagamentoSessaoResumo,
  SessaoOperacional,
} from "../types";
import { FechamentoExpedienteModal } from "./FechamentoExpedienteModal";
import { RecebimentoMesaPanel } from "./RecebimentoMesaPanel";

interface CaixaShellProps {
  initialData: CaixaBootstrapData;
  initialMesaId?: string;
}

export function CaixaShell({ initialData, initialMesaId }: CaixaShellProps) {
  const router = useRouter();
  const [mesas, setMesas] = useState<MesaOperacional[]>(initialData.mesas);
  const [sessoes, setSessoes] = useState<SessaoOperacional[]>(
    initialData.sessoesAtivas
  );
  const [chamadosFechamento, setChamadosFechamento] = useState<
    ChamadoOperacional[]
  >(initialData.chamadosFechamento);
  const [detalhesBroadcast, setDetalhesBroadcast] = useState<
    Record<string, FechamentoDetalheRealtime>
  >({});

  const [sessaoModalId, setSessaoModalId] = useState<string | null>(() =>
    initialMesaId
      ? initialData.sessoesAtivas.find((s) => s.mesa_id === initialMesaId)?.id ??
        null
      : null
  );
  const [expedienteModalOpen, setExpedienteModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setMesas(initialData.mesas);
    setSessoes(initialData.sessoesAtivas);
    setChamadosFechamento(initialData.chamadosFechamento);
  }, [
    initialData.chamadosFechamento,
    initialData.mesas,
    initialData.sessoesAtivas,
  ]);

  const supabase = useMemo(() => createClient(), []);
  const { playAlert } = useAlertSound();
  const restauranteId = initialData.staff.restauranteId;

  const mesaMap = useMemo(
    () => new Map(mesas.map((m) => [m.id, m])),
    [mesas]
  );

  const pedidosPorSessao = useMemo(() => {
    const map = new Map<string, CaixaBootstrapData["pedidosAtivos"]>();
    for (const pedido of initialData.pedidosAtivos) {
      const list = map.get(pedido.sessao_mesa_id) ?? [];
      list.push(pedido);
      map.set(pedido.sessao_mesa_id, list);
    }
    return map;
  }, [initialData.pedidosAtivos]);

  const pagamentosPorSessao = useMemo(() => {
    const map = new Map<string, PagamentoSessaoResumo[]>();
    for (const pag of initialData.pagamentosSessao) {
      const list = map.get(pag.sessao_mesa_id) ?? [];
      list.push(pag);
      map.set(pag.sessao_mesa_id, list);
    }
    return map;
  }, [initialData.pagamentosSessao]);

  const { subtotalPorSessao, pagoPorSessao } = useMemo(() => {
    const abertoMap = new Map<string, number>();
    const pagoMap = new Map<string, number>();

    for (const pedido of initialData.pedidosAtivos) {
      const somaAberto = pedido.itens.reduce(
        (acc, item) => acc + getSaldoAbertoItem(item),
        0
      );
      const somaPago = pedido.itens.reduce(
        (acc, item) => acc + getValorPagoItem(item),
        0
      );

      abertoMap.set(
        pedido.sessao_mesa_id,
        Number(
          ((abertoMap.get(pedido.sessao_mesa_id) ?? 0) + somaAberto).toFixed(2)
        )
      );
      pagoMap.set(
        pedido.sessao_mesa_id,
        Number(
          ((pagoMap.get(pedido.sessao_mesa_id) ?? 0) + somaPago).toFixed(2)
        )
      );
    }

    for (const [sessaoId, pags] of pagamentosPorSessao.entries()) {
      const valorParcialPago = pags
        .filter((p) => p.tipo === "parcial_valor")
        .reduce((acc, p) => acc + Number(p.valor_recebido ?? 0), 0);

      if (valorParcialPago > 0) {
        const atualAberto = abertoMap.get(sessaoId) ?? 0;
        const atualPago = pagoMap.get(sessaoId) ?? 0;
        abertoMap.set(
          sessaoId,
          Math.max(0, Number((atualAberto - valorParcialPago).toFixed(2)))
        );
        pagoMap.set(
          sessaoId,
          Number((atualPago + valorParcialPago).toFixed(2))
        );
      }
    }

    return { subtotalPorSessao: abertoMap, pagoPorSessao: pagoMap };
  }, [initialData.pedidosAtivos, pagamentosPorSessao]);

  useEffect(() => {
    const dbChannel = supabase
      .channel(`caixa-db-${restauranteId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "mesas",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        (payload) => {
          const updated = payload.new as MesaOperacional;
          setMesas((prev) =>
            prev.map((m) => (m.id === updated.id ? updated : m))
          );
          if (updated.status === "fechamento_solicitado") {
            router.refresh();
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "sessoes_mesa",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        () => {
          router.refresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chamados_garcom",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const novo = payload.new as ChamadoOperacional;
            if (
              novo.tipo === "fechamento_conta" &&
              novo.status === "pendente"
            ) {
              setChamadosFechamento((prev) =>
                prev.some((c) => c.id === novo.id) ? prev : [...prev, novo]
              );
              playAlert("fechamento");
              router.refresh();
            }
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as ChamadoOperacional;
            if (updated.status === "atendido") {
              setChamadosFechamento((prev) =>
                prev.filter((c) => c.id !== updated.id)
              );
            }
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pedido_itens",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        () => {
          router.refresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pagamentos_sessao",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        () => {
          router.refresh();
        }
      )
      .subscribe();

    const broadcastChannel = supabase
      .channel(`caixa:${restauranteId}`)
      .on(
        "broadcast",
        { event: "fechamento_solicitado" },
        ({ payload }) => {
          const detalhe = payload as FechamentoDetalheRealtime | undefined;
          if (!detalhe?.sessaoMesaId) return;
          setDetalhesBroadcast((prev) => ({
            ...prev,
            [detalhe.sessaoMesaId]: detalhe,
          }));
          playAlert("fechamento");
          router.refresh();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(dbChannel);
      void supabase.removeChannel(broadcastChannel);
    };
  }, [playAlert, restauranteId, router, supabase]);

  const handleRecebimentoConcluido = useCallback(
    (info: {
      mesaId: string;
      sessaoId: string;
      valorRecebido: number;
      tudoPago: boolean;
      mesaLiberada: boolean;
      saldoRestante: number;
    }) => {
      setErrorMessage(null);
      if (info.mesaLiberada) {
        setSessoes((prev) => prev.filter((s) => s.id !== info.sessaoId));
        setMesas((prev) =>
          prev.map((m) =>
            m.id === info.mesaId
              ? { ...m, status: "livre", sessao_atual_id: null }
              : m
          )
        );
        setSessaoModalId((curr) => (curr === info.sessaoId ? null : curr));
        setFeedback(
          `Recebimento concluído (${formatCurrencyBRL(
            info.valorRecebido
          )})! Mesa liberada para o próximo cliente.`
        );
      } else {
        setMesas((prev) =>
          prev.map((m) =>
            m.id === info.mesaId ? { ...m, status: "ocupada" } : m
          )
        );
        setSessoes((prev) =>
          prev.map((s) =>
            s.id === info.sessaoId
              ? { ...s, solicitacao_fechamento: null }
              : s
          )
        );
        setFeedback(
          info.tudoPago
            ? `Recebimento de ${formatCurrencyBRL(
                info.valorRecebido
              )} registrado! 100% do saldo quitado.`
            : `Recebimento parcial de ${formatCurrencyBRL(
                info.valorRecebido
              )} registrado! Mesa segue ocupada com saldo restante de ${formatCurrencyBRL(
                info.saldoRestante
              )}.`
        );
      }

      setChamadosFechamento((prev) =>
        prev.filter((c) => c.mesa_id !== info.mesaId)
      );
      setDetalhesBroadcast((prev) => {
        const next = { ...prev };
        delete next[info.sessaoId];
        return next;
      });
      router.refresh();
    },
    [router]
  );

  const sessoesSolicitandoFechamento = useMemo(() => {
    const idsChamados = new Set(
      chamadosFechamento
        .map((c) => c.sessao_mesa_id)
        .filter((id): id is string => Boolean(id))
    );
    const idsBroadcast = new Set(Object.keys(detalhesBroadcast));
    return sessoes.filter((s) => {
      const mesa = mesaMap.get(s.mesa_id);
      return (
        idsChamados.has(s.id) ||
        idsBroadcast.has(s.id) ||
        s.solicitacao_fechamento != null ||
        mesa?.status === "fechamento_solicitado"
      );
    });
  }, [chamadosFechamento, detalhesBroadcast, mesaMap, sessoes]);

  const sessaoModal = useMemo(
    () => sessoes.find((s) => s.id === sessaoModalId) ?? null,
    [sessaoModalId, sessoes]
  );

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-cyan-400">
            {initialData.staff.restauranteNome} • Recebimento Presencial
          </span>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Frente de Caixa Gerencial
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setExpedienteModalOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/25"
          >
            <Lock className="h-4 w-4" />
            <span>Encerrar Expediente & Fechar Caixa</span>
          </button>

          <Link
            href="/painel/salao"
            className="inline-flex min-h-11 items-center rounded-xl border border-slate-800 bg-[#111827] px-4 text-xs font-semibold text-emerald-300 hover:border-emerald-500/50"
          >
            Ir para Salão
          </Link>
        </div>
      </header>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {errorMessage}
        </div>
      ) : null}

      {/* Fila Destacada: Solicitações de Fechamento importadas automaticamente da mesa */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
          <BellRing className="h-4 w-4" />
          <span>
            Solicitações de Fechamento ({sessoesSolicitandoFechamento.length})
          </span>
        </div>

        {sessoesSolicitandoFechamento.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6 text-center text-xs text-slate-400">
            Nenhuma mesa aguardando fechamento no momento. Você também pode
            dividir ou cobrar qualquer mesa diretamente na seção abaixo.
          </div>
        ) : (
          <div className="grid gap-4">
            {sessoesSolicitandoFechamento.map((sessao) => (
              <RecebimentoMesaPanel
                key={sessao.id}
                mesa={mesaMap.get(sessao.mesa_id)}
                sessao={sessao}
                pedidosSessao={pedidosPorSessao.get(sessao.id) ?? []}
                pagamentosSessao={pagamentosPorSessao.get(sessao.id) ?? []}
                detalheBroadcast={detalhesBroadcast[sessao.id]}
                onRecebimentoConcluido={handleRecebimentoConcluido}
              />
            ))}
          </div>
        )}
      </section>

      {/* Lista de Comandas Abertas para Divisão Direta no Caixa */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-200">
          Comandas Abertas ({sessoes.length})
        </h2>

        {sessoes.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
            Nenhuma comanda ativa no momento.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sessoes.map((sessao) => {
              const mesa = mesaMap.get(sessao.mesa_id);
              const saldoAberto =
                subtotalPorSessao.get(sessao.id) ?? sessao.valor_total ?? 0;
              const jaPago = pagoPorSessao.get(sessao.id) ?? 0;

              return (
                <div
                  key={sessao.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#111827] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs text-slate-400">Mesa</span>
                      <p className="text-lg font-bold text-white">
                        {mesa ? formatMesaLabel(mesa.numero_identificador) : "—"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-emerald-400">
                        {formatCurrencyBRL(saldoAberto)}
                      </p>
                      {jaPago > 0 ? (
                        <p className="text-[11px] font-medium text-emerald-300/80">
                          ✓ Já pago: {formatCurrencyBRL(jaPago)}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <p className="mt-2 text-[11px] text-slate-400">
                    Aberta às{" "}
                    {new Date(sessao.aberta_em).toLocaleTimeString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>

                  <button
                    type="button"
                    onClick={() => setSessaoModalId(sessao.id)}
                    className="mt-4 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Receber / Dividir / Fechar Mesa</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Unificado de Cobrança e Divisão Direta no Balcão */}
      {sessaoModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Cobrança e divisão de comanda"
        >
          <RecebimentoMesaPanel
            mesa={mesaMap.get(sessaoModal.mesa_id)}
            sessao={sessaoModal}
            pedidosSessao={pedidosPorSessao.get(sessaoModal.id) ?? []}
            pagamentosSessao={pagamentosPorSessao.get(sessaoModal.id) ?? []}
            detalheBroadcast={detalhesBroadcast[sessaoModal.id]}
            isModal
            onClose={() => setSessaoModalId(null)}
            onRecebimentoConcluido={handleRecebimentoConcluido}
          />
        </div>
      ) : null}

      {expedienteModalOpen ? (
        <FechamentoExpedienteModal
          onClose={() => setExpedienteModalOpen(false)}
          onSuccessReset={(msg) => {
            setFeedback(msg);
            router.refresh();
          }}
        />
      ) : null}
    </main>
  );
}
