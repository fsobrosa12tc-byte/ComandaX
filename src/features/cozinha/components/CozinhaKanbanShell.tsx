"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Printer,
  Settings2,
  User,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ComandaImpressaoModal,
  printComandaCozinhaIframe,
} from "@/components/cozinha/ComandaCozinhaPrint";
import {
  formatMesaLabel,
  formatNumeroPedido,
} from "@/features/mesa/format";
import { useAlertSound } from "@/features/painel/hooks/use-alert-sound";
import {
  canAdvanceCozinhaStatus,
  canConfigureCozinha,
} from "@/lib/rbac";
import { createClient } from "@/lib/supabase/client";
import type {
  FormatoImpressaoCozinha,
  ModoOperacaoCozinha,
  StatusPedido,
} from "@/types/database.types";
import type {
  CozinhaBootstrapData,
  PedidoKanban,
  SetorFiltroCozinha,
} from "../types";

interface CozinhaKanbanShellProps {
  initialData: CozinhaBootstrapData;
}

const KANBAN_COLUMNS: Array<{
  status: Extract<
    StatusPedido,
    "recebido" | "em_preparo" | "pronto" | "entregue"
  >;
  titulo: string;
  accentDot: string;
  headerBorder: string;
  countBadge: string;
  actionLabel?: string;
  nextStatus?: Extract<
    StatusPedido,
    "em_preparo" | "pronto" | "entregue"
  >;
  actionBtnClass?: string;
}> = [
  {
    status: "recebido",
    titulo: "Recebidos (Fila)",
    accentDot: "bg-amber-400",
    headerBorder: "border-amber-500/40",
    countBadge: "bg-amber-500/15 text-amber-300",
    actionLabel: "Iniciar Preparo",
    nextStatus: "em_preparo",
    actionBtnClass:
      "bg-amber-500 text-slate-950 hover:bg-amber-400",
  },
  {
    status: "em_preparo",
    titulo: "Em Preparo",
    accentDot: "bg-cyan-400",
    headerBorder: "border-cyan-500/40",
    countBadge: "bg-cyan-500/15 text-cyan-300",
    actionLabel: "Marcar Pronto ✓",
    nextStatus: "pronto",
    actionBtnClass:
      "bg-cyan-500 text-slate-950 hover:bg-cyan-400",
  },
  {
    status: "pronto",
    titulo: "Prontos para Entrega",
    accentDot: "bg-emerald-400",
    headerBorder: "border-emerald-500/40",
    countBadge: "bg-emerald-500/15 text-emerald-300",
    actionLabel: "Confirmar Entrega",
    nextStatus: "entregue",
    actionBtnClass:
      "bg-emerald-500 text-slate-950 hover:bg-emerald-400",
  },
  {
    status: "entregue",
    titulo: "Entregues no Turno",
    accentDot: "bg-slate-400",
    headerBorder: "border-slate-700/80",
    countBadge: "bg-slate-800 text-slate-300",
  },
];

const MODOS_OPERACAO: Array<{
  id: ModoOperacaoCozinha;
  label: string;
}> = [
  { id: "kanban", label: "Kanban Digital" },
  { id: "impressao", label: "Impressão Térmica" },
  { id: "hibrido", label: "Híbrido (Kanban + Impressão)" },
];

const FORMATOS_IMPRESSAO: Array<{
  id: FormatoImpressaoCozinha;
  label: string;
}> = [
  { id: "80mm", label: "80mm" },
  { id: "58mm", label: "58mm" },
  { id: "a4", label: "A4" },
];

export function CozinhaKanbanShell({ initialData }: CozinhaKanbanShellProps) {
  const [pedidos, setPedidos] = useState<PedidoKanban[]>(initialData.pedidos);
  const [sequenciaAtual, setSequenciaAtual] = useState<number>(
    initialData.sequenciaPedidoAtual
  );
  const [modoOperacao, setModoOperacao] = useState<ModoOperacaoCozinha>(
    initialData.modoOperacao
  );
  const [formatoImpressao, setFormatoImpressao] =
    useState<FormatoImpressaoCozinha>(initialData.formatoImpressao);
  const [setorFiltro, setSetorFiltro] =
    useState<SetorFiltroCozinha>("todos");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [configOpen, setConfigOpen] = useState(false);
  const [previewPedido, setPreviewPedido] = useState<PedidoKanban | null>(null);
  const [updatingPedidoId, setUpdatingPedidoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const supabase = useMemo(() => createClient(), []);
  const { playAlert, volume, setVolume } = useAlertSound();
  const restauranteId = initialData.staff.restauranteId;
  const restauranteNome = initialData.staff.restauranteNome;
  const canAdvanceStatus = canAdvanceCozinhaStatus(
    initialData.staff.role,
    initialData.staff.email
  );
  const canConfigure = canConfigureCozinha(
    initialData.staff.role,
    initialData.staff.email
  );

  const seenPedidoIdsRef = useRef<Set<string>>(
    new Set(initialData.pedidos.map((p) => p.id))
  );
  const soundEnabledRef = useRef(soundEnabled);
  const modoOperacaoRef = useRef(modoOperacao);
  const formatoImpressaoRef = useRef(formatoImpressao);
  const setorFiltroRef = useRef(setorFiltro);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    modoOperacaoRef.current = modoOperacao;
  }, [modoOperacao]);

  useEffect(() => {
    formatoImpressaoRef.current = formatoImpressao;
  }, [formatoImpressao]);

  useEffect(() => {
    setorFiltroRef.current = setorFiltro;
  }, [setorFiltro]);

  // Atualiza cronômetro ao vivo a cada 15 segundos
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const syncPedidos = useCallback(async () => {
    try {
      const response = await fetch("/api/cozinha/pedidos", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) return;

      const payload = (await response.json()) as {
        ok?: boolean;
        data?: CozinhaBootstrapData;
      };

      if (!payload.ok || !payload.data) return;

      const incoming = payload.data.pedidos;
      const novosPedidosRecebidos: PedidoKanban[] = [];

      for (const pedido of incoming) {
        if (!seenPedidoIdsRef.current.has(pedido.id)) {
          seenPedidoIdsRef.current.add(pedido.id);
          if (pedido.status === "recebido") {
            novosPedidosRecebidos.push(pedido);
          }
        }
      }

      setPedidos(incoming);
      setSequenciaAtual(payload.data.sequenciaPedidoAtual);

      if (novosPedidosRecebidos.length > 0) {
        if (soundEnabledRef.current) {
          playAlert("chamado");
        }
        if (
          modoOperacaoRef.current === "impressao" ||
          modoOperacaoRef.current === "hibrido"
        ) {
          for (const novo of novosPedidosRecebidos) {
            printComandaCozinhaIframe({
              pedido: novo,
              restauranteNome,
              formato: formatoImpressaoRef.current,
              setorFiltro: setorFiltroRef.current,
            });
          }
        }
      }
    } catch {
      // Ignore transient network errors during background sync.
    }
  }, [playAlert, restauranteNome]);

  useEffect(() => {
    const channel = supabase
      .channel(`cozinha-live-${restauranteId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pedidos",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        () => {
          void syncPedidos();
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
          void syncPedidos();
        }
      )
      .subscribe();

    const intervalId = window.setInterval(() => {
      if (document.hidden) return;
      void syncPedidos();
    }, 3000);

    const handleVisibility = () => {
      if (!document.hidden && document.visibilityState === "visible") {
        void syncPedidos();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      void supabase.removeChannel(channel);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [restauranteId, supabase, syncPedidos]);

  const handleAdvanceStatus = async (
    pedidoId: string,
    nextStatus: StatusPedido
  ) => {
    setErrorMessage(null);
    setUpdatingPedidoId(pedidoId);

    // Otimismo imediato na UI para operação fluida em 1 clique
    const prevPedidos = pedidos;
    setPedidos((curr) =>
      curr.map((p) => (p.id === pedidoId ? { ...p, status: nextStatus } : p))
    );

    try {
      const response = await fetch("/api/cozinha/pedidos/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedidoId, status: nextStatus }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setPedidos(prevPedidos);
        setErrorMessage(payload.error ?? "Erro ao mover pedido.");
      }
    } catch {
      setPedidos(prevPedidos);
      setErrorMessage("Falha de conexão ao atualizar pedido.");
    } finally {
      setUpdatingPedidoId(null);
    }
  };

  const handleSaveConfig = async (updates: {
    modoOperacao?: ModoOperacaoCozinha;
    formatoImpressao?: FormatoImpressaoCozinha;
  }) => {
    setErrorMessage(null);
    if (updates.modoOperacao) setModoOperacao(updates.modoOperacao);
    if (updates.formatoImpressao) setFormatoImpressao(updates.formatoImpressao);

    try {
      const response = await fetch("/api/cozinha/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        showFeedback(
          "Modo aplicado nesta sessão (rode a migration 003 para persistência definitiva)."
        );
        return;
      }
      showFeedback("Preferência operacional da cozinha salva!");
    } catch {
      showFeedback("Modo aplicado nesta sessão.");
    }
  };

  const pedidosPorSetor = useMemo(() => {
    return pedidos
      .map((pedido) => {
        if (setorFiltro === "todos") return pedido;
        const itensFiltrados = pedido.itens.filter((item) =>
          setorFiltro === "cozinha"
            ? item.setor_impressao === "cozinha"
            : item.setor_impressao === "bar" || item.setor_impressao === "copa"
        );
        return { ...pedido, itens: itensFiltrados };
      })
      .filter((pedido) => pedido.itens.length > 0);
  }, [pedidos, setorFiltro]);

  const volumePercent = Math.round(volume * 100);
  const VolumeIcon =
    !soundEnabled || volumePercent === 0
      ? VolumeX
      : volumePercent < 50
        ? Volume1
        : Volume2;

  const proximoNumeroDisplay = formatNumeroPedido(sequenciaAtual + 1);

  return (
    <main className="space-y-4">
      {/* Cabeçalho Compacto & Seletor de Modo do Restaurante */}
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-[#111827]/70 p-4 xl:flex-row xl:items-center xl:justify-between">
        {/* Esquerda: Título + Próximo Número + Filtro Setor */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white">
                  Cozinha & Produção
                </h1>
                <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                  Próximo: {proximoNumeroDisplay}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {restauranteNome} • Tempo real e fila de produção
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#090E1A] p-1">
            {(
              [
                { id: "todos", label: "Todos" },
                { id: "cozinha", label: "Cozinha" },
                { id: "bar_copa", label: "Bar/Copa" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSetorFiltro(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  setorFiltro === opt.id
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Centro: Seletor de Modelo Operacional (apenas Gerente / Mestre) */}
        {canConfigure ? (
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#090E1A] p-1">
            {MODOS_OPERACAO.map((modo) => (
              <button
                key={modo.id}
                type="button"
                onClick={() => void handleSaveConfig({ modoOperacao: modo.id })}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  modoOperacao === modo.id
                    ? "bg-cyan-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {modo.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-[#090E1A] px-3 py-1.5 text-xs font-medium text-slate-300">
            Modo: {MODOS_OPERACAO.find((m) => m.id === modoOperacao)?.label}
          </div>
        )}

        {/* Direita: Volume Alerta Sonoro + Configuração de Impressora */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#090E1A] px-3 py-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playAlert("chamado");
              }}
              aria-label={soundEnabled ? "Silenciar alerta" : "Ativar alerta"}
              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                soundEnabled && volumePercent > 0
                  ? "text-emerald-400"
                  : "text-slate-400"
              }`}
            >
              <VolumeIcon className="h-4 w-4" />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={volumePercent}
              aria-label="Volume de novos pedidos"
              onChange={(e) => {
                const pct = Number(e.target.value);
                setVolume(pct / 100);
                if (pct > 0 && !soundEnabled) setSoundEnabled(true);
              }}
              className="h-1.5 w-20 cursor-pointer accent-emerald-500"
            />
            <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-slate-300">
              {volumePercent}%
            </span>
            <button
              type="button"
              onClick={() => {
                if (!soundEnabled) setSoundEnabled(true);
                playAlert("chamado", volume === 0 ? 1 : volume);
              }}
              className="rounded-lg border border-slate-700 bg-[#111827] px-2 py-0.5 text-[11px] font-semibold text-cyan-300 hover:border-cyan-500/60"
            >
              Testar
            </button>
          </div>

          {canConfigure ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setConfigOpen((v) => !v)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs font-semibold text-slate-200 hover:border-slate-700"
              >
                <Settings2 className="h-4 w-4 text-cyan-400" />
                <span>Bobina: {formatoImpressao.toUpperCase()}</span>
              </button>

              {configOpen ? (
                <div className="absolute right-0 top-12 z-40 w-56 rounded-xl border border-slate-800 bg-[#111827] p-3 shadow-2xl">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Formato da Comanda
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {FORMATOS_IMPRESSAO.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => {
                          void handleSaveConfig({ formatoImpressao: fmt.id });
                          setConfigOpen(false);
                        }}
                        className={`rounded-lg border py-1.5 text-xs font-semibold ${
                          formatoImpressao === fmt.id
                            ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                            : "border-slate-800 bg-[#090E1A] text-slate-300"
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {errorMessage}
        </div>
      ) : null}

      {modoOperacao === "impressao" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200">
          <span>
            <strong>Modo Impressão Térmica Automática ativo ({formatoImpressao.toUpperCase()}):</strong>{" "}
            novos pedidos disparam impressão direta automaticamente (acompanhe a fila abaixo ou imprima manualmente).
          </span>
        </div>
      ) : null}

      {/* Quadro Kanban de 4 Colunas */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 xl:h-[calc(100vh-205px)]">
        {KANBAN_COLUMNS.map((col) => {
          const cards = pedidosPorSetor.filter((p) => {
            if (col.status === "recebido") return p.status === "recebido";
            if (col.status === "em_preparo") return p.status === "em_preparo";
            if (col.status === "pronto") return p.status === "pronto";
            return p.status === "entregue";
          });

          const cardsOrdenados =
            col.status === "entregue"
              ? [...cards].sort((a, b) =>
                  b.created_at.localeCompare(a.created_at)
                )
              : cards;

          return (
            <div
              key={col.status}
              className="flex min-h-[320px] flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-[#111827]/85"
            >
              <div
                className={`flex items-center justify-between border-b px-4 py-3 ${col.headerBorder}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${col.accentDot}`} />
                  <h2 className="text-sm font-semibold text-white">
                    {col.titulo}
                  </h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${col.countBadge}`}
                >
                  {cardsOrdenados.length}
                </span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {cardsOrdenados.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    Nenhum pedido nesta coluna
                  </p>
                ) : (
                  cardsOrdenados.map((pedido) => {
                    const waitMinutes = Math.max(
                      0,
                      Math.floor(
                        (nowMs - new Date(pedido.created_at).getTime()) / 60000
                      )
                    );
                    const timerClass =
                      pedido.status === "entregue"
                        ? "bg-slate-800 text-slate-400 border-slate-700"
                        : waitMinutes >= 20
                          ? "animate-pulse bg-rose-500/20 text-rose-300 border-rose-500/50"
                          : waitMinutes >= 12
                            ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                            : "bg-slate-800/90 text-slate-300 border-slate-700";

                    const mesaBadge = formatMesaLabel(pedido.mesa_numero).toUpperCase();
                    const numeroPedidoStr = formatNumeroPedido(
                      pedido.numero_pedido_dia,
                      pedido.numero_sequencial
                    );

                    return (
                      <article
                        key={pedido.id}
                        className="flex flex-col rounded-xl border border-slate-800/90 bg-[#090E1A] p-3.5 shadow-sm"
                      >
                        {/* Linha 1: Identificação + Cronômetro */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-white px-2 py-0.5 text-xs font-extrabold tracking-tight text-slate-950">
                              {mesaBadge}
                            </span>
                            <span className="rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-xs font-bold text-cyan-300">
                              {numeroPedidoStr}
                            </span>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${timerClass}`}
                          >
                            <Clock className="h-3 w-3" />
                            <span>{String(waitMinutes).padStart(2, "0")} min</span>
                          </span>
                        </div>

                        {/* Linha 2: Origem + Horário */}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2 text-[11px] text-slate-400">
                          <span>
                            {new Date(pedido.created_at).toLocaleTimeString(
                              "pt-BR",
                              {
                                timeZone: "America/Sao_Paulo",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </span>

                          <div className="flex items-center gap-1.5">
                            {pedido.cliente_nome_opcional ? (
                              <span className="inline-flex items-center gap-1 text-slate-200">
                                <User className="h-3 w-3 text-cyan-400" />
                                {pedido.cliente_nome_opcional}
                              </span>
                            ) : null}
                            {pedido.lancado_por_garcom_id ? (
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Garçom
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Lista de Itens */}
                        <ul className="mt-2.5 space-y-2">
                          {pedido.itens.map((item) => (
                            <li key={item.id} className="text-xs">
                              <p className="font-medium text-white">
                                <span className="font-bold text-emerald-400">
                                  {item.quantidade}x
                                </span>{" "}
                                {item.produto_nome}
                              </p>
                              {item.adicionais.length > 0 ? (
                                <p className="mt-0.5 pl-3 text-[11px] text-slate-400">
                                  + {item.adicionais.join(", ")}
                                </p>
                              ) : null}
                              {item.observacao ? (
                                <p className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-800/50 bg-amber-950/40 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                  <span>{item.observacao}</span>
                                </p>
                              ) : null}
                            </li>
                          ))}
                        </ul>

                        {pedido.observacao_geral ? (
                          <div className="mt-2.5 rounded-lg border border-amber-800/50 bg-amber-950/40 px-2.5 py-1.5 text-[11px] font-medium text-amber-300">
                            Obs geral: {pedido.observacao_geral}
                          </div>
                        ) : null}

                        {/* Rodapé de Ação (1 Clique + Reimpressão) */}
                        <div className="mt-3 flex items-center gap-2 pt-1">
                          {canAdvanceStatus && col.nextStatus && col.actionLabel ? (
                            <button
                              type="button"
                              disabled={updatingPedidoId === pedido.id}
                              onClick={() =>
                                void handleAdvanceStatus(
                                  pedido.id,
                                  col.nextStatus!
                                )
                              }
                              className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors disabled:opacity-60 ${col.actionBtnClass}`}
                            >
                              <span>{col.actionLabel}</span>
                              {col.nextStatus !== "pronto" ? (
                                <ArrowRight className="h-3.5 w-3.5" />
                              ) : null}
                            </button>
                          ) : (
                            <div className="flex min-h-9 flex-1 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-[11px] font-medium text-slate-400">
                              {col.nextStatus ? "Visualização" : "Concluído no turno"}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => setPreviewPedido(pedido)}
                            title="Visualizar e imprimir comanda"
                            aria-label={`Imprimir comanda ${numeroPedidoStr}`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </section>

      {previewPedido ? (
        <ComandaImpressaoModal
          pedido={previewPedido}
          restauranteNome={restauranteNome}
          formato={formatoImpressao}
          setorFiltro={setorFiltro}
          onClose={() => setPreviewPedido(null)}
        />
      ) : null}
    </main>
  );
}
