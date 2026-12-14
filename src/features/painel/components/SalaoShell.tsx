"use client";

import {
  ArrowLeftRight,
  BellRing,
  CheckCircle2,
  DoorOpen,
  ExternalLink,
  Plus,
  UtensilsCrossed,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { formatMesaLabel } from "@/features/mesa/format";
import { getPublicAppOrigin } from "@/lib/app-url";
import { canOperateCaixa, canOperateSalao } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/client";
import {
  atenderChamadoAction,
  carregarConsumoMesaAction,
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
import { PedidoAssistidoModal } from "./PedidoAssistidoModal";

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
  const [sessaoIdsComConsumo, setSessaoIdsComConsumo] = useState<Set<string>>(
    () => new Set(initialData.sessaoIdsComConsumo)
  );
  const [chamados, setChamados] = useState<ChamadoOperacional[]>(
    initialData.chamadosPendentes
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [confirmCancelarMesaId, setConfirmCancelarMesaId] = useState<
    string | null
  >(null);
  const [mesaAssistida, setMesaAssistida] = useState<MesaOperacional | null>(
    null
  );
  const [mesaConsumoAlvo, setMesaConsumoAlvo] =
    useState<MesaOperacional | null>(null);
  const [consumoDetalhe, setConsumoDetalhe] =
    useState<ConsumoMesaDetalhe | null>(null);
  const [consumoLoading, setConsumoLoading] = useState(false);
  const [consumoError, setConsumoError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { playAlert, volume, setVolume } = useAlertSound();
  const restauranteId = initialData.staff.restauranteId;
  const canManageSalao = canOperateSalao(
    initialData.staff.role,
    initialData.staff.email
  );
  const canGoCaixa = canOperateCaixa(
    initialData.staff.role,
    initialData.staff.email
  );

  useEffect(() => {
    setMesas(initialData.mesas);
    setSessaoIdsComConsumo(new Set(initialData.sessaoIdsComConsumo));
    setChamados(initialData.chamadosPendentes);
  }, [
    initialData.chamadosPendentes,
    initialData.mesas,
    initialData.sessaoIdsComConsumo,
  ]);
  const volumePercent = Math.round(volume * 100);
  const VolumeIcon =
    !soundEnabled || volumePercent === 0
      ? VolumeX
      : volumePercent < 50
        ? Volume1
        : Volume2;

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
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pedidos",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        (payload) => {
          const row = payload.new as { sessao_mesa_id?: string; status?: string };
          if (row?.sessao_mesa_id && row.status !== "cancelado") {
            setSessaoIdsComConsumo((prev) => {
              const next = new Set(prev);
              next.add(row.sessao_mesa_id!);
              return next;
            });
          } else {
            router.refresh();
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [playAlert, restauranteId, router, soundEnabled, supabase]);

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

  const handleResponderTrocaMesa = (
    chamado: ChamadoOperacional,
    acao: "autorizar" | "recusar"
  ) => {
    setErrorMessage(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/salao/autorizar-troca", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            chamadoId: chamado.id,
            mesaOrigemId: chamado.mesa_id,
            mesaDestinoId: chamado.mesa_destino_id,
            acao,
          }),
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          error?: string;
          data?: { recusada: boolean; novaMesaNumero?: string };
        };
        if (!res.ok || !payload.ok) {
          setErrorMessage(payload.error ?? "Erro ao processar troca de mesa.");
          return;
        }
        setChamados((prev) => prev.filter((c) => c.id !== chamado.id));
        if (payload.data?.recusada) {
          showFeedback("Solicitação de troca recusada.");
        } else {
          showFeedback(
            `Troca autorizada! Comanda transferida para ${formatMesaLabel(
              payload.data?.novaMesaNumero
            )}.`
          );
        }
        router.refresh();
      } catch {
        setErrorMessage("Falha de comunicação ao responder troca de mesa.");
      }
    });
  };

  const handleCancelarMesaVazia = (
    mesaId: string,
    sessaoMesaId?: string | null
  ) => {
    setErrorMessage(null);
    setConsumoError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/salao/cancelar-mesa-vazia", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            mesaId,
            sessaoMesaId: sessaoMesaId ?? null,
          }),
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !payload.ok) {
          const msg =
            payload.error ?? "Não foi possível cancelar a abertura da mesa.";
          setErrorMessage(msg);
          setConsumoError(msg);
          return;
        }
        setConfirmCancelarMesaId(null);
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
        showFeedback("Abertura cancelada sem consumo. Mesa retornou para Livre.");
        router.refresh();
      } catch {
        setErrorMessage("Falha de comunicação ao cancelar abertura da mesa.");
      }
    });
  };

  const chamadosPrioritarios = useMemo(
    () =>
      chamados.filter(
        (c) =>
          c.tipo === "abertura_mesa" ||
          c.tipo === "atendimento" ||
          c.tipo === "troca_mesa"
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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-[#111827] px-3 py-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playAlert("chamado");
              }}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                soundEnabled && volumePercent > 0
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-slate-800/80 text-slate-400"
              }`}
            >
              <VolumeIcon className="h-4 w-4" />
              <span>
                {soundEnabled && volumePercent > 0
                  ? "Alerta Sonoro Ativo"
                  : "Som Silenciado"}
              </span>
            </button>

            <div className="flex items-center gap-2 pl-1">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={volumePercent}
                aria-label="Volume do alerta sonoro"
                onChange={(e) => {
                  const pct = Number(e.target.value);
                  setVolume(pct / 100);
                  if (pct > 0 && !soundEnabled) {
                    setSoundEnabled(true);
                  }
                }}
                className="h-1.5 w-24 cursor-pointer accent-emerald-500"
              />
              <span className="w-9 text-right text-[11px] font-semibold tabular-nums text-slate-300">
                {volumePercent}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!soundEnabled) setSoundEnabled(true);
                playAlert("chamado", volume === 0 ? 1 : volume);
              }}
              className="rounded-lg border border-slate-700 bg-[#090E1A] px-2.5 py-1 text-[11px] font-semibold text-cyan-300 transition-colors hover:border-cyan-500/60"
            >
              Testar
            </button>
          </div>

          {canGoCaixa ? (
            <Link
              href="/painel/caixa"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-800 bg-[#111827] px-4 text-xs font-semibold text-cyan-300 hover:border-cyan-500/50"
            >
              Ir para Caixa
            </Link>
          ) : null}
        </div>
      </header>

      {!canManageSalao ? (
        <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-3 text-xs font-medium text-cyan-200">
          Modo Visualização (Caixa): acompanhe a ocupação do salão e clique em
          uma mesa aberta para consultar o consumo.
        </div>
      ) : null}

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
              const isTroca = chamado.tipo === "troca_mesa";
              const mesaDestino =
                isTroca && chamado.mesa_destino_id
                  ? mesaMap.get(chamado.mesa_destino_id)
                  : undefined;

              return (
                <div
                  key={chamado.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 ${
                    isTroca
                      ? "border-emerald-500/60 bg-emerald-500/15"
                      : isAbertura
                        ? "border-amber-500/60 bg-amber-500/15"
                        : "border-cyan-500/50 bg-cyan-500/10"
                  }`}
                >
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      {isTroca ? (
                        <ArrowLeftRight className="h-4 w-4 text-emerald-400" />
                      ) : null}
                      <span>
                        {isTroca
                          ? `${
                              mesa
                                ? formatMesaLabel(mesa.numero_identificador)
                                : "Mesa —"
                            } solicita troca para ${
                              mesaDestino
                                ? formatMesaLabel(
                                    mesaDestino.numero_identificador
                                  )
                                : "outra mesa"
                            }`
                          : `${
                              mesa
                                ? formatMesaLabel(mesa.numero_identificador)
                                : "Mesa —"
                            } • ${
                              isAbertura
                                ? "Solicitou Abertura"
                                : "Chamou Garçom"
                            }`}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-300">
                      Recebido às{" "}
                      {new Date(chamado.created_at).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>

                  {isTroca ? (
                    canManageSalao ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleResponderTrocaMesa(chamado, "autorizar")
                          }
                          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
                        >
                          <ArrowLeftRight className="h-4 w-4" />
                          <span>Autorizar Troca</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleResponderTrocaMesa(chamado, "recusar")
                          }
                          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#090E1A] px-3.5 text-xs font-semibold text-slate-300 transition-colors hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-60"
                        >
                          <X className="h-4 w-4" />
                          <span>Recusar</span>
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-300">
                        Aguardando Garçom/Gerente
                      </span>
                    )
                  ) : isAbertura ? (
                    canManageSalao ? (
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
                      <span className="text-[11px] font-medium text-slate-300">
                        Aguardando Garçom
                      </span>
                    )
                  ) : canManageSalao ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {mesa ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setMesaAssistida(mesa)}
                          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
                        >
                          <Plus className="h-4 w-4" />
                          <span>Lançar Pedido</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleAtenderChamado(chamado.id)}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Atendido</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-300">
                      Chamado em aberto
                    </span>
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
                  {canManageSalao ? (
                    mesa.status === "livre" ||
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
                    )
                  ) : null}

                  {canManageSalao &&
                  (mesa.status === "aguardando_abertura" ||
                    (mesa.status === "ocupada" &&
                      Boolean(mesa.sessao_atual_id) &&
                      !sessaoIdsComConsumo.has(mesa.sessao_atual_id!))) ? (
                    confirmCancelarMesaId === mesa.id ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5"
                      >
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setConfirmCancelarMesaId(null)}
                          className="flex-1 rounded-lg border border-slate-700 bg-[#090E1A] py-1.5 text-[11px] font-semibold text-slate-300"
                        >
                          Voltar
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            handleCancelarMesaVazia(
                              mesa.id,
                              mesa.sessao_atual_id
                            )
                          }
                          className="flex-1 rounded-lg bg-rose-600 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                        >
                          Confirmar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmCancelarMesaId(mesa.id);
                        }}
                        className="flex min-h-9 w-full items-center justify-center gap-1 rounded-xl border border-rose-500/35 bg-rose-950/20 px-2.5 text-[11px] font-semibold text-rose-300 transition-colors hover:bg-rose-950/45 disabled:opacity-60"
                      >
                        <X className="h-3 w-3" />
                        <span>Cancelar Abertura (Sem Consumo)</span>
                      </button>
                    )
                  ) : null}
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
          onLancarPedido={(mesaId) => {
            const target = mesaMap.get(mesaId);
            setMesaConsumoAlvo(null);
            setConsumoDetalhe(null);
            setConsumoError(null);
            if (target) {
              setMesaAssistida(target);
            }
          }}
          onSolicitarFechamento={handleSolicitarFechamentoModal}
          onFecharMesa={handleFecharMesaModal}
          canCancelarSemConsumo={canManageSalao}
          readOnlySalao={!canManageSalao}
          onCancelarMesaVazia={handleCancelarMesaVazia}
        />
      ) : null}

      {/* Modal Completo de Pedido Assistido pelo Garçom */}
      {mesaAssistida ? (
        <PedidoAssistidoModal
          mesa={mesaAssistida}
          categorias={initialData.categorias}
          produtos={initialData.produtos}
          onClose={() => setMesaAssistida(null)}
          onSuccess={() => {
            setMesaAssistida(null);
            showFeedback(
              "Pedido assistido enviado para a cozinha e fila de impressão!"
            );
            router.refresh();
          }}
        />
      ) : null}
    </main>
  );
}
