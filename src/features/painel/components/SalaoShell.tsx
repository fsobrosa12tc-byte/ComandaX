"use client";

import {
  BellRing,
  CheckCircle2,
  DoorOpen,
  ExternalLink,
  Minus,
  Plus,
  Send,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { formatCurrencyBRL, formatMesaLabel } from "@/features/mesa/format";
import { getPublicAppOrigin } from "@/lib/app-url";
import { createClient } from "@/lib/supabase/client";
import {
  atenderChamadoAction,
  carregarConsumoMesaAction,
  lancarPedidoAssistidoAction,
  liberarMesaAction,
  solicitarFechamentoPeloGarcomAction,
} from "../actions";
import { useAlertSound } from "../hooks/use-alert-sound";
import type {
  ChamadoOperacional,
  ConsumoMesaDetalhe,
  MesaOperacional,
  SalaoBootstrapData,
  StatusMesa,
} from "../types";
import { MesaConsumoModal } from "./MesaConsumoModal";

const MESA_STATUS_STYLE: Record<
  StatusMesa,
  { label: string; cardClass: string; badgeClass: string }
> = {
  livre: {
    label: "Livre",
    cardClass: "border-slate-800 bg-[#111827] hover:border-slate-700",
    badgeClass: "bg-slate-800 text-slate-300",
  },
  aguardando_abertura: {
    label: "Aguardando Abertura",
    cardClass:
      "border-amber-500/60 bg-amber-500/10 shadow-lg shadow-amber-500/10",
    badgeClass: "bg-amber-500/20 text-amber-300",
  },
  ocupada: {
    label: "Ocupada",
    cardClass: "border-emerald-500/40 bg-[#111827]",
    badgeClass: "bg-emerald-500/15 text-emerald-400",
  },
  fechamento_solicitado: {
    label: "Fechamento Solicitado",
    cardClass: "border-cyan-500/60 bg-cyan-500/10 shadow-lg shadow-cyan-500/10",
    badgeClass: "bg-cyan-500/20 text-cyan-300",
  },
};

interface SalaoShellProps {
  initialData: SalaoBootstrapData;
}

export function SalaoShell({ initialData }: SalaoShellProps) {
  const [mesas, setMesas] = useState<MesaOperacional[]>(initialData.mesas);
  const [chamados, setChamados] = useState<ChamadoOperacional[]>(
    initialData.chamadosPendentes
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mesaAssistida, setMesaAssistida] = useState<MesaOperacional | null>(
    null
  );
  const [mesaConsumoAlvo, setMesaConsumoAlvo] =
    useState<MesaOperacional | null>(null);
  const [consumoDetalhe, setConsumoDetalhe] =
    useState<ConsumoMesaDetalhe | null>(null);
  const [consumoLoading, setConsumoLoading] = useState(false);
  const [consumoError, setConsumoError] = useState<string | null>(null);
  const [itensAssistidos, setItensAssistidos] = useState<
    Record<string, number>
  >({});
  const [clienteNomeAssistido, setClienteNomeAssistido] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { playAlert } = useAlertSound();
  const restauranteId = initialData.staff.restauranteId;

  const mesaMap = useMemo(
    () => new Map(mesas.map((m) => [m.id, m])),
    [mesas]
  );

  useEffect(() => {
    const channel = supabase
      .channel(`salao-live-${restauranteId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "mesas",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        (payload) => {
          if (payload.eventType === "UPDATE") {
            const updated = payload.new as MesaOperacional;
            setMesas((prev) =>
              prev.map((m) => (m.id === updated.id ? updated : m))
            );
          } else if (payload.eventType === "INSERT") {
            const created = payload.new as MesaOperacional;
            setMesas((prev) => [...prev, created]);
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
            if (novo.status === "pendente") {
              setChamados((prev) =>
                prev.some((c) => c.id === novo.id) ? prev : [...prev, novo]
              );
              if (soundEnabled) {
                playAlert(
                  novo.tipo === "abertura_mesa"
                    ? "abertura"
                    : novo.tipo === "fechamento_conta"
                      ? "fechamento"
                      : "chamado"
                );
              }
            }
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as ChamadoOperacional;
            setChamados((prev) =>
              updated.status === "atendido"
                ? prev.filter((c) => c.id !== updated.id)
                : prev.map((c) => (c.id === updated.id ? updated : c))
            );
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [playAlert, restauranteId, soundEnabled, supabase]);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const handleLiberarMesa = (mesaId: string, chamadoId?: string) => {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await liberarMesaAction({ mesaId, chamadoId });
      if (!result.ok || !result.data) {
        setErrorMessage(result.error ?? "Erro ao liberar mesa.");
        return;
      }

      setMesas((prev) =>
        prev.map((m) =>
          m.id === mesaId
            ? {
                ...m,
                status: "ocupada",
                sessao_atual_id: result.data!.sessaoId,
              }
            : m
        )
      );
      setChamados((prev) =>
        prev.filter(
          (c) => !(c.mesa_id === mesaId && c.tipo === "abertura_mesa")
        )
      );
      showFeedback("Mesa liberada! Cardápio desbloqueado no celular do cliente.");
    });
  };

  const handleAtenderChamado = (chamadoId: string) => {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await atenderChamadoAction({ chamadoId });
      if (!result.ok) {
        setErrorMessage(result.error ?? "Erro ao atender chamado.");
        return;
      }
      setChamados((prev) => prev.filter((c) => c.id !== chamadoId));
      showFeedback("Chamado marcado como atendido.");
    });
  };

  const handleEnviarPedidoAssistido = () => {
    if (!mesaAssistida?.sessao_atual_id) return;
    const itens = Object.entries(itensAssistidos)
      .filter(([, qty]) => qty > 0)
      .map(([produtoId, quantidade]) => ({ produtoId, quantidade }));

    if (itens.length === 0) {
      setErrorMessage("Selecione ao menos 1 item para o pedido assistido.");
      return;
    }

    setErrorMessage(null);
    startTransition(async () => {
      const result = await lancarPedidoAssistidoAction({
        mesaId: mesaAssistida.id,
        sessaoMesaId: mesaAssistida.sessao_atual_id!,
        clienteNomeOpcional: clienteNomeAssistido || undefined,
        itens,
      });

      if (!result.ok) {
        setErrorMessage(result.error ?? "Erro ao lançar pedido assistido.");
        return;
      }

      setItensAssistidos({});
      setClienteNomeAssistido("");
      setMesaAssistida(null);
      showFeedback("Pedido assistido enviado à cozinha e fila de impressão!");
    });
  };

  const handleAbrirConsumoMesa = (mesa: MesaOperacional) => {
    setMesaConsumoAlvo(mesa);
    setConsumoDetalhe(null);
    setConsumoError(null);
    setConsumoLoading(true);
    void carregarConsumoMesaAction({ mesaId: mesa.id })
      .then((res) => {
        if (!res.ok || !res.data) {
          setConsumoError(res.error ?? "Erro ao carregar consumo da mesa.");
          return;
        }
        setConsumoDetalhe(res.data);
      })
      .finally(() => setConsumoLoading(false));
  };

  const handleSolicitarFechamentoModal = (
    mesaId: string,
    sessaoMesaId: string
  ) => {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await solicitarFechamentoPeloGarcomAction({
        mesaId,
        sessaoMesaId,
      });
      if (!res.ok) {
        setConsumoError(res.error ?? "Erro ao enviar fechamento ao caixa.");
        return;
      }
      setMesas((prev) =>
        prev.map((m) =>
          m.id === mesaId ? { ...m, status: "fechamento_solicitado" } : m
        )
      );
      setConsumoDetalhe((prev) =>
        prev
          ? { ...prev, mesa: { ...prev.mesa, status: "fechamento_solicitado" } }
          : null
      );
      showFeedback("Solicitação de fechamento enviada ao Caixa!");
    });
  };

  const handleFecharMesaModal = (mesaId: string, sessaoMesaId: string) => {
    setErrorMessage(null);
    setConsumoError(null);
    startTransition(async () => {
      try {
        const response = await fetch("/api/mesa/fechar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            mesaId,
            sessaoMesaId,
          }),
        });

        const payload = (await response.json()) as {
          ok?: boolean;
          error?: string;
        };

        if (!response.ok || !payload.ok) {
          setConsumoError(
            payload.error ?? "Erro ao encerrar e liberar a mesa."
          );
          return;
        }

        setMesas((prev) =>
          prev.map((m) =>
            m.id === mesaId
              ? { ...m, status: "livre", sessao_atual_id: null }
              : m
          )
        );
        setChamados((prev) => prev.filter((c) => c.mesa_id !== mesaId));
        setMesaConsumoAlvo(null);
        setConsumoDetalhe(null);
        setConsumoError(null);
        showFeedback("Mesa encerrada e liberada para o próximo cliente!");
        router.refresh();
      } catch {
        setConsumoError("Falha de conexão ao liberar a mesa.");
      }
    });
  };

  const chamadosPrioritarios = useMemo(
    () =>
      chamados.filter(
        (c) => c.tipo === "abertura_mesa" || c.tipo === "atendimento"
      ),
    [chamados]
  );

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-emerald-400">
            {initialData.staff.restauranteNome} • Operação de Salão
          </span>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Painel do Garçom
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playAlert("chamado");
            }}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              soundEnabled
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-slate-800 bg-[#111827] text-slate-400"
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            <span>{soundEnabled ? "Alerta Sonoro Ativo" : "Som Silenciado"}</span>
          </button>

          <Link
            href="/painel/caixa"
            className="inline-flex min-h-11 items-center rounded-xl border border-slate-800 bg-[#111827] px-4 text-xs font-semibold text-cyan-300 hover:border-cyan-500/50"
          >
            Ir para Caixa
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

      {/* Banner Prioritário de Chamados em Tempo Real */}
      {chamadosPrioritarios.length > 0 ? (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <BellRing className="h-4 w-4 animate-bounce" />
            <span>Alertas Prioritários ({chamadosPrioritarios.length})</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {chamadosPrioritarios.map((chamado) => {
              const mesa = mesaMap.get(chamado.mesa_id);
              const isAbertura = chamado.tipo === "abertura_mesa";

              return (
                <div
                  key={chamado.id}
                  className={`flex items-center justify-between gap-4 rounded-2xl border p-4 ${
                    isAbertura
                      ? "border-amber-500/60 bg-amber-500/15"
                      : "border-cyan-500/50 bg-cyan-500/10"
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {mesa ? formatMesaLabel(mesa.numero_identificador) : "Mesa —"} •{" "}
                      {isAbertura ? "Solicitou Abertura" : "Chamou Garçom"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-300">
                      Recebido às{" "}
                      {new Date(chamado.created_at).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>

                  {isAbertura ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        handleLiberarMesa(chamado.mesa_id, chamado.id)
                      }
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
                    >
                      <DoorOpen className="h-4 w-4" />
                      <span>Liberar Mesa Agora</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleAtenderChamado(chamado.id)}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Atendido</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Mapa Visual de Mesas */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-200">
            Mapa do Salão ({mesas.length} mesas)
          </h2>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-300">
              Livre
            </span>
            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-amber-300">
              Aguardando Abertura
            </span>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-400">
              Ocupada
            </span>
            <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-cyan-300">
              Fechamento
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {mesas.map((mesa) => {
            const style = MESA_STATUS_STYLE[mesa.status];
            const isAberta =
              mesa.status === "ocupada" ||
              mesa.status === "fechamento_solicitado";

            return (
              <div
                key={mesa.id}
                role={isAberta ? "button" : undefined}
                tabIndex={isAberta ? 0 : undefined}
                onClick={isAberta ? () => handleAbrirConsumoMesa(mesa) : undefined}
                onKeyDown={
                  isAberta
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleAbrirConsumoMesa(mesa);
                        }
                      }
                    : undefined
                }
                className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                  style.cardClass
                } ${
                  isAberta
                    ? "cursor-pointer hover:border-emerald-400/70 hover:ring-1 hover:ring-cyan-500/30"
                    : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs text-slate-400">Mesa</span>
                    <p className="text-xl font-bold text-white">
                      {mesa.numero_identificador}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${style.badgeClass}`}
                    >
                      {style.label}
                    </span>
                    <a
                      href={`${getPublicAppOrigin()}/${initialData.staff.restauranteSlug}/mesa/${mesa.qr_code_token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-400 hover:text-cyan-300"
                    >
                      <span>Link Cliente</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {isAberta ? (
                  <p className="mt-2.5 text-[11px] font-semibold text-cyan-300">
                    Ver Consumo →
                  </p>
                ) : null}

                <div className="mt-4 flex flex-col gap-2">
                  {mesa.status === "livre" ||
                  mesa.status === "aguardando_abertura" ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLiberarMesa(mesa.id);
                      }}
                      className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
                    >
                      <DoorOpen className="h-3.5 w-3.5" />
                      <span>
                        {mesa.status === "aguardando_abertura"
                          ? "Liberar Mesa Agora"
                          : "Abrir Manualmente"}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMesaAssistida(mesa);
                      }}
                      className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#090E1A] px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-emerald-500/50"
                    >
                      <UtensilsCrossed className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Pedido Assistido</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Modal de Consumo da Mesa Aberta */}
      {mesaConsumoAlvo ? (
        <MesaConsumoModal
          mesaNumero={mesaConsumoAlvo.numero_identificador}
          loading={consumoLoading}
          detalhe={consumoDetalhe}
          errorMessage={consumoError}
          isSubmitting={isPending}
          onClose={() => {
            setMesaConsumoAlvo(null);
            setConsumoDetalhe(null);
            setConsumoError(null);
          }}
          onSolicitarFechamento={handleSolicitarFechamentoModal}
          onFecharMesa={handleFecharMesaModal}
        />
      ) : null}

      {/* Modal de Pedido Assistido */}
      {mesaAssistida ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Pedido assistido Mesa ${mesaAssistida.numero_identificador}`}
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-slate-800 bg-[#090E1A]">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Pedido Assistido • {formatMesaLabel(mesaAssistida.numero_identificador)}
                </h3>
                <p className="text-xs text-slate-400">
                  Lançamento rápido pelo garçom direto para cozinha/bar
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMesaAssistida(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <input
                type="text"
                maxLength={60}
                value={clienteNomeAssistido}
                onChange={(e) => setClienteNomeAssistido(e.target.value)}
                placeholder="Primeiro nome do cliente (opcional)"
                className="h-11 w-full rounded-xl border border-slate-800 bg-[#111827] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />

              <div className="space-y-2">
                {initialData.produtos.map((produto) => {
                  const qty = itensAssistidos[produto.id] ?? 0;
                  return (
                    <div
                      key={produto.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {produto.nome}
                        </p>
                        <p className="text-xs text-emerald-400">
                          {formatCurrencyBRL(produto.preco)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setItensAssistidos((prev) => ({
                              ...prev,
                              [produto.id]: Math.max(0, (prev[produto.id] ?? 0) - 1),
                            }))
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#090E1A] text-slate-300"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-semibold text-white">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setItensAssistidos((prev) => ({
                              ...prev,
                              [produto.id]: (prev[produto.id] ?? 0) + 1,
                            }))
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <footer className="border-t border-slate-800 px-5 py-4">
              <button
                type="button"
                disabled={isPending}
                onClick={handleEnviarPedidoAssistido}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>
                  {isPending
                    ? "Enviando pedido..."
                    : "Confirmar e Enviar para Cozinha"}
                </span>
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </main>
  );
}
