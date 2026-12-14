"use client";

import {
  Banknote,
  BellRing,
  CheckCircle2,
  CreditCard,
  Lock,
  QrCode,
  Receipt,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { formatCurrencyBRL, formatMesaLabel } from "@/features/mesa/format";
import { createClient } from "@/lib/supabase/client";
import { useAlertSound } from "../hooks/use-alert-sound";
import type {
  CaixaBootstrapData,
  ChamadoOperacional,
  FechamentoDetalheRealtime,
  MeioPagamentoCaixa,
  MesaOperacional,
  ModoFechamentoConta,
  SessaoOperacional,
} from "../types";
import { FechamentoExpedienteModal } from "./FechamentoExpedienteModal";

const MEIOS_PAGAMENTO: Array<{
  id: MeioPagamentoCaixa;
  label: string;
  icon: typeof CreditCard;
}> = [
  { id: "credito", label: "Crédito", icon: CreditCard },
  { id: "debito", label: "Débito", icon: CreditCard },
  { id: "pix", label: "Pix", icon: QrCode },
  { id: "dinheiro", label: "Dinheiro", icon: Banknote },
];

const MODO_LABEL: Record<ModoFechamentoConta, string> = {
  integral: "Pagamento Integral",
  igualitario: "Divisão Igualitária",
  por_itens: "Divisão por Itens Consumidos",
};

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

  const [sessaoSelecionada, setSessaoSelecionada] =
    useState<SessaoOperacional | null>(() =>
      initialMesaId
        ? initialData.sessoesAtivas.find((s) => s.mesa_id === initialMesaId) ??
          null
        : null
    );
  const [meioPagamento, setMeioPagamento] =
    useState<MeioPagamentoCaixa>("pix");
  const [ajusteGerencialStr, setAjusteGerencialStr] = useState("0");
  const [expedienteModalOpen, setExpedienteModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const supabase = useMemo(() => createClient(), []);
  const { playAlert } = useAlertSound();
  const restauranteId = initialData.staff.restauranteId;

  const mesaMap = useMemo(
    () => new Map(mesas.map((m) => [m.id, m])),
    [mesas]
  );

  const subtotalPorSessao = useMemo(() => {
    const map = new Map<string, number>();
    for (const pedido of initialData.pedidosAtivos) {
      const somaPedido = pedido.itens.reduce(
        (acc, item) => acc + item.subtotal,
        0
      );
      map.set(
        pedido.sessao_mesa_id,
        Number(((map.get(pedido.sessao_mesa_id) ?? 0) + somaPedido).toFixed(2))
      );
    }
    return map;
  }, [initialData.pedidosAtivos]);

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
        (payload) => {
          if (payload.eventType === "INSERT") {
            const created = payload.new as SessaoOperacional;
            if (created.status === "ativa") {
              setSessoes((prev) => [
                ...prev,
                { ...created, valor_total: Number(created.valor_total) },
              ]);
            }
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as SessaoOperacional;
            setSessoes((prev) =>
              updated.status === "encerrada"
                ? prev.filter((s) => s.id !== updated.id)
                : prev.map((s) =>
                    s.id === updated.id
                      ? { ...updated, valor_total: Number(updated.valor_total) }
                      : s
                  )
            );
          }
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
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(dbChannel);
      void supabase.removeChannel(broadcastChannel);
    };
  }, [playAlert, restauranteId, router, supabase]);

  const getValorBaseSessao = (sessao: SessaoOperacional) => {
    const calculado = subtotalPorSessao.get(sessao.id);
    const broadcastVal = detalhesBroadcast[sessao.id]?.valorTotalMesa;
    return broadcastVal ?? calculado ?? sessao.valor_total ?? 0;
  };

  const ajusteNumerico = useMemo(() => {
    const normalized = ajusteGerencialStr.replace(",", ".");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [ajusteGerencialStr]);

  const handleConfirmarBaixa = () => {
    if (!sessaoSelecionada) return;
    setErrorMessage(null);

    const detalhe = detalhesBroadcast[sessaoSelecionada.id];
    const valorBase = getValorBaseSessao(sessaoSelecionada);
    const modoFechamento: ModoFechamentoConta =
      detalhe?.modoFechamento ??
      sessaoSelecionada.modo_fechamento ??
      "integral";

    startTransition(async () => {
      try {
        const response = await fetch("/api/mesa/fechar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            mesaId: sessaoSelecionada.mesa_id,
            sessaoMesaId: sessaoSelecionada.id,
            meioPagamentoCaixa: meioPagamento,
            modoFechamento,
            qtdPessoasDivisao:
              detalhe?.qtdPessoasDivisao ??
              sessaoSelecionada.qtd_pessoas_divisao,
            valorBase,
            ajusteGerencial: ajusteNumerico,
          }),
        });

        const payload = (await response.json()) as {
          ok?: boolean;
          error?: string;
          data?: { valorFinal: number };
        };

        if (!response.ok || !payload.ok || !payload.data) {
          setErrorMessage(payload.error ?? "Erro ao dar baixa no caixa.");
          return;
        }

        const mesaId = sessaoSelecionada.mesa_id;
        const sessaoId = sessaoSelecionada.id;
        setSessoes((prev) => prev.filter((s) => s.id !== sessaoId));
        setChamadosFechamento((prev) =>
          prev.filter((c) => c.mesa_id !== mesaId)
        );
        setMesas((prev) =>
          prev.map((m) =>
            m.id === mesaId
              ? { ...m, status: "livre", sessao_atual_id: null }
              : m
          )
        );
        setSessaoSelecionada(null);
        setAjusteGerencialStr("0");
        setFeedback(
          `Baixa concluída (${formatCurrencyBRL(
            payload.data.valorFinal
          )})! Mesa liberada para o próximo cliente.`
        );
        router.refresh();
      } catch {
        setErrorMessage("Falha de comunicação ao fechar a mesa no caixa.");
      }
    });
  };

  const sessoesSolicitandoFechamento = useMemo(() => {
    const idsChamados = new Set(
      chamadosFechamento
        .map((c) => c.sessao_mesa_id)
        .filter((id): id is string => Boolean(id))
    );
    const idsBroadcast = new Set(Object.keys(detalhesBroadcast));
    return sessoes.filter(
      (s) => idsChamados.has(s.id) || idsBroadcast.has(s.id)
    );
  }, [chamadosFechamento, detalhesBroadcast, sessoes]);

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

      {/* Fila Destacada: Solicitações de Fechamento */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
          <BellRing className="h-4 w-4" />
          <span>
            Solicitações de Fechamento ({sessoesSolicitandoFechamento.length})
          </span>
        </div>

        {sessoesSolicitandoFechamento.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6 text-center text-xs text-slate-400">
            Nenhuma mesa aguardando fechamento no momento.
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {sessoesSolicitandoFechamento.map((sessao) => {
              const mesa = mesaMap.get(sessao.mesa_id);
              const detalhe = detalhesBroadcast[sessao.id];
              const valorTotal = getValorBaseSessao(sessao);
              const modo =
                detalhe?.modoFechamento ??
                sessao.modo_fechamento ??
                "integral";

              return (
                <article
                  key={sessao.id}
                  className="rounded-2xl border border-cyan-500/50 bg-[#111827] p-5 shadow-lg shadow-cyan-500/10"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                        {MODO_LABEL[modo]}
                      </span>
                      <h2 className="mt-2 text-lg font-bold text-white">
                        {mesa ? formatMesaLabel(mesa.numero_identificador) : "Mesa —"}
                      </h2>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-slate-400">Total Mesa</p>
                      <p className="text-xl font-bold text-emerald-400">
                        {formatCurrencyBRL(valorTotal)}
                      </p>
                    </div>
                  </div>

                  {modo === "igualitario" && detalhe?.qtdPessoasDivisao ? (
                    <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 py-2.5 text-xs">
                      <span className="flex items-center gap-1.5 text-slate-300">
                        <Users className="h-3.5 w-3.5 text-cyan-400" />
                        Dividido por {detalhe.qtdPessoasDivisao} pessoas
                      </span>
                      <span className="font-semibold text-cyan-300">
                        {formatCurrencyBRL(
                          detalhe.valorIndividualCalculado ??
                            valorTotal / detalhe.qtdPessoasDivisao
                        )}{" "}
                        / pessoa
                      </span>
                    </div>
                  ) : null}

                  {modo === "por_itens" &&
                  detalhe?.itensSelecionados &&
                  detalhe.itensSelecionados.length > 0 ? (
                    <div className="mt-3 space-y-1.5 rounded-xl border border-slate-800 bg-[#090E1A] p-3 text-xs">
                      <p className="font-semibold text-amber-300">
                        Itens selecionados pelo cliente:
                      </p>
                      {detalhe.itensSelecionados.map((item) => (
                        <div
                          key={item.pedidoItemId}
                          className="flex justify-between text-slate-300"
                        >
                          <span>
                            {item.produtoNome}
                            {item.fracaoDivisao > 1
                              ? ` (÷ ${item.fracaoDivisao})`
                              : ""}
                          </span>
                          <span className="font-medium">
                            {formatCurrencyBRL(item.valorParcela)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between border-t border-slate-800 pt-1.5 font-semibold text-amber-300">
                        <span>Subtotal individual</span>
                        <span>
                          {formatCurrencyBRL(
                            detalhe.valorIndividualCalculado ?? 0
                          )}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      setAjusteGerencialStr("0");
                      setSessaoSelecionada(sessao);
                    }}
                    className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <Receipt className="h-4 w-4" />
                    <span>Registrar Recebimento e Dar Baixa</span>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Lista de Comandas Abertas */}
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
              const valorBase = getValorBaseSessao(sessao);

              return (
                <div
                  key={sessao.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#111827] p-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs text-slate-400">Mesa</span>
                      <p className="text-lg font-bold text-white">
                        {mesa?.numero_identificador ?? "—"}
                      </p>
                    </div>
                    <p className="text-lg font-bold text-emerald-400">
                      {formatCurrencyBRL(valorBase)}
                    </p>
                  </div>

                  <p className="mt-2 text-[11px] text-slate-400">
                    Aberta às{" "}
                    {new Date(sessao.aberta_em).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setAjusteGerencialStr("0");
                      setSessaoSelecionada(sessao);
                    }}
                    className="mt-4 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#090E1A] text-xs font-semibold text-slate-200 hover:border-emerald-500/50"
                  >
                    <Receipt className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Fechar Comanda</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal de Baixa Gerencial */}
      {sessaoSelecionada ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Baixa gerencial de comanda"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#090E1A]">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Baixa Gerencial •{" "}
                  {formatMesaLabel(
                    mesaMap.get(sessaoSelecionada.mesa_id)?.numero_identificador
                  )}
                </h3>
                <p className="text-xs text-slate-400">
                  Registro presencial de recebimento (sem emissão fiscal)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSessaoSelecionada(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-4">
              <div>
                <p className="text-xs font-medium text-slate-300">
                  Meio de pagamento na maquininha / balcão
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {MEIOS_PAGAMENTO.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMeioPagamento(id)}
                      className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${
                        meioPagamento === id
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                          : "border-slate-800 bg-[#111827] text-slate-300"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="ajuste-gerencial"
                  className="block text-xs font-medium text-slate-300"
                >
                  Desconto (-) ou Acréscimo (+) gerencial em R$
                </label>
                <input
                  id="ajuste-gerencial"
                  type="text"
                  inputMode="decimal"
                  value={ajusteGerencialStr}
                  onChange={(e) => setAjusteGerencialStr(e.target.value)}
                  placeholder="Ex: -10.00 ou 15.00"
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#111827] px-3.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Consumo base</span>
                  <span>
                    {formatCurrencyBRL(getValorBaseSessao(sessaoSelecionada))}
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-xs text-slate-400">
                  <span>Ajuste gerencial</span>
                  <span>{formatCurrencyBRL(ajusteNumerico)}</span>
                </div>
                <div className="mt-2.5 flex justify-between border-t border-slate-800 pt-2.5 text-base font-bold text-emerald-400">
                  <span>Total a receber</span>
                  <span>
                    {formatCurrencyBRL(
                      Math.max(
                        0,
                        getValorBaseSessao(sessaoSelecionada) + ajusteNumerico
                      )
                    )}
                  </span>
                </div>
              </div>
            </div>

            <footer className="border-t border-slate-800 px-5 py-4">
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmarBaixa}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {isPending
                    ? "Encerrando comanda..."
                    : "Confirmar Pagamento & Fechar Mesa"}
                </span>
              </button>
            </footer>
          </div>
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
