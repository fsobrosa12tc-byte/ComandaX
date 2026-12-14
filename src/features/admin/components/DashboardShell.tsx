"use client";

import {
  Activity,
  AlertTriangle,
  Banknote,
  BarChart3,
  Clock,
  CreditCard,
  DollarSign,
  Printer,
  QrCode,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatCurrencyBRL, formatMesaLabel } from "@/features/mesa/format";
import { escapeHtml, printHtmlInHiddenIframe } from "@/lib/print/iframe-print";
import { createClient } from "@/lib/supabase/client";
import type { InsightCapsule } from "@/services/ai/schemas";
import type { MeioPagamentoCaixa } from "@/types/database.types";
import type { DashboardBootstrapData, DashboardPeriodKey } from "../types";
import { AdminNav } from "./AdminNav";

interface DashboardShellProps {
  data: DashboardBootstrapData;
}

const PERIOD_OPTIONS: Array<{ key: DashboardPeriodKey; label: string }> = [
  { key: "hoje", label: "Hoje" },
  { key: "7d", label: "7 dias" },
  { key: "30d", label: "30 dias" },
  { key: "custom", label: "Personalizado" },
];

const IMPACT_BADGE: Record<InsightCapsule["impacto"], string> = {
  alto: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  medio: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  baixo: "bg-slate-800 text-slate-300 border-slate-700",
};

const MEIO_STYLE: Record<
  MeioPagamentoCaixa,
  { icon: typeof QrCode; barClass: string; badgeClass: string }
> = {
  pix: {
    icon: QrCode,
    barClass: "from-emerald-500 to-teal-400",
    badgeClass: "text-emerald-400",
  },
  debito: {
    icon: CreditCard,
    barClass: "from-cyan-500 to-sky-400",
    badgeClass: "text-cyan-400",
  },
  credito: {
    icon: CreditCard,
    barClass: "from-amber-500 to-orange-400",
    badgeClass: "text-amber-400",
  },
  dinheiro: {
    icon: Banknote,
    barClass: "from-slate-300 to-slate-400",
    badgeClass: "text-slate-200",
  },
};

function buildDashboardResumoHtml(data: DashboardBootstrapData): string {
  const meiosRows = data.meiosPagamento
    .map(
      (m) => `
      <div class="row">
        <span>${escapeHtml(m.label)} (${m.quantidade}x):</span>
        <strong>${escapeHtml(formatCurrencyBRL(m.total))} (${m.percentual.toFixed(1)}%)</strong>
      </div>`
    )
    .join("");

  const topRows = data.topProdutos
    .map(
      (p, idx) => `
      <div class="row">
        <span>${idx + 1}. ${escapeHtml(p.nome)} (${p.quantidade} un)</span>
        <strong>${escapeHtml(formatCurrencyBRL(p.receita))}</strong>
      </div>`
    )
    .join("");

  const emissao = new Date().toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Resumo Financeiro - ${escapeHtml(data.staff.restauranteNome)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      background: #ffffff;
      color: #000000;
      font-family: "Courier New", Courier, monospace;
      font-size: 13px;
      line-height: 1.45;
      max-width: 175mm;
      margin: 0 auto;
    }
    .center { text-align: center; }
    .box { border: 2px solid #000000; padding: 10px; margin: 12px 0; }
    .row { display: flex; justify-content: space-between; margin: 4px 0; }
    h1 { font-size: 16px; margin: 0 0 4px 0; }
    h2 { font-size: 13px; margin: 12px 0 6px 0; border-bottom: 1px solid #000000; padding-bottom: 2px; }
  </style>
</head>
<body>
  <div class="center">
    <h1>${escapeHtml(data.staff.restauranteNome.toUpperCase())}</h1>
    <div><strong>RESUMO FINANCEIRO EXECUTIVO (REGIME DE CAIXA)</strong></div>
    <div>Período: ${escapeHtml(data.periodo.from)} a ${escapeHtml(data.periodo.to)} (${data.periodo.dias} dias)</div>
    <div>Emissão: ${escapeHtml(emissao)}</div>
  </div>

  <div class="box">
    <div class="row"><span>Faturamento Recebido (Caixa):</span><strong>${escapeHtml(formatCurrencyBRL(data.kpis.faturamentoBruto))}</strong></div>
    <div class="row"><span>Consumo em Aberto no Salão:</span><strong>${escapeHtml(formatCurrencyBRL(data.kpis.consumoEmAbertoSalao))}</strong></div>
    <div class="row"><span>Ticket Médio por Mesa:</span><strong>${escapeHtml(formatCurrencyBRL(data.kpis.ticketMedioMesa))}</strong></div>
    <div class="row"><span>Sessões / Mesas Atendidas:</span><strong>${data.kpis.totalSessoesAtendidas} (${data.kpis.totalPedidos} pedidos válidos)</strong></div>
    <div class="row"><span>Receita Incremental IA (${data.kpis.taxaConversaoIaPercent.toFixed(1)}%):</span><strong>${escapeHtml(formatCurrencyBRL(data.kpis.receitaIncrementalIa))}</strong></div>
    <div class="row"><span>Cancelamentos no Período (${data.kpis.totalCancelamentos}):</span><strong>${escapeHtml(formatCurrencyBRL(data.kpis.totalCanceladoReais))}</strong></div>
  </div>

  <h2>CONCILIAÇÃO POR MEIO DE PAGAMENTO</h2>
  ${meiosRows}

  <h2>TOP 5 PRODUTOS POR FATURAMENTO</h2>
  ${topRows || "<div>Sem vendas registradas no período.</div>"}

  <div class="center" style="margin-top: 18px; border-top: 1px solid #000; padding-top: 6px;">
    ComandaX • Marks AI • Conferência Gerencial Interna
  </div>
</body>
</html>`;
}

export function DashboardShell({ data }: DashboardShellProps) {
  const router = useRouter();
  const [liveData, setLiveData] = useState<DashboardBootstrapData>(data);
  const [customFrom, setCustomFrom] = useState(data.periodo.from);
  const [customTo, setCustomTo] = useState(data.periodo.to);
  const [insights, setInsights] = useState<InsightCapsule[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);

  const supabase = useMemo(() => createClient(), []);
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setLiveData(data);
    setCustomFrom(data.periodo.from);
    setCustomTo(data.periodo.to);
  }, [data]);

  const refetchKpis = useCallback(async () => {
    setRefreshing(true);
    try {
      const query = new URLSearchParams({
        period: liveData.periodo.key,
        from: liveData.periodo.from,
        to: liveData.periodo.to,
      });
      const response = await fetch(`/api/dashboard/kpis?${query.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) return;
      const payload = (await response.json()) as {
        ok?: boolean;
        data?: DashboardBootstrapData;
      };
      if (payload.ok && payload.data) {
        setLiveData(payload.data);
      }
    } catch {
      // Silencioso em falhas transitórias de rede
    } finally {
      setRefreshing(false);
    }
  }, [liveData.periodo.from, liveData.periodo.key, liveData.periodo.to]);

  useEffect(() => {
    const restauranteId = liveData.staff.restauranteId;
    const scheduleRefetch = () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void refetchKpis();
      }, 350);
    };

    const channel = supabase
      .channel(`dashboard-live-${restauranteId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pagamentos_sessao",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        scheduleRefetch
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "sessoes_mesa",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        scheduleRefetch
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pedidos",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        scheduleRefetch
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "mesas",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        scheduleRefetch
      )
      .subscribe();

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      void supabase.removeChannel(channel);
    };
  }, [liveData.staff.restauranteId, refetchKpis, supabase]);

  useEffect(() => {
    if (!liveData.staff.iaUpsellAtiva) return;

    const controller = new AbortController();
    setLoadingInsights(true);

    const horariosPico = [...liveData.vendasPorHora]
      .sort((a, b) => b.pedidos - a.pedidos)
      .slice(0, 3)
      .map((p) => ({ faixaHora: p.hora, totalPedidos: p.pedidos }));

    fetch("/api/ai/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        periodoDias: liveData.periodo.dias,
        metricas: {
          periodoDias: liveData.periodo.dias,
          horariosPico,
          topItens: liveData.topProdutos.slice(0, 5).map((p) => ({
            nome: p.nome,
            quantidadeVendida: p.quantidade,
            receitaTotal: p.receita,
          })),
          totalPedidos: liveData.kpis.totalPedidos,
          pedidosComIaUpsell: liveData.kpis.pedidosComIa,
          taxaConversaoIaPercent: liveData.kpis.taxaConversaoIaPercent,
          tempoMedioMesaMinutos: liveData.kpis.tempoMedioGiroMinutos,
          ticketMedioReais: liveData.kpis.ticketMedioMesa,
        },
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (res: { enabled?: boolean; capsulas?: InsightCapsule[] } | null) => {
          if (res?.enabled && Array.isArray(res.capsulas)) {
            setInsights(res.capsulas);
          }
        }
      )
      .catch(() => {
        setInsights([]);
      })
      .finally(() => setLoadingInsights(false));

    return () => controller.abort();
  }, [liveData]);

  const applyPeriod = (key: DashboardPeriodKey) => {
    if (key === "custom") {
      router.push(
        `/painel/dashboard?period=custom&from=${customFrom}&to=${customTo}`
      );
      return;
    }
    router.push(`/painel/dashboard?period=${key}`);
  };

  const maxReceitaHora = Math.max(
    1,
    ...liveData.vendasPorHora.map((point) => point.receita)
  );
  const maxReceitaProduto = Math.max(
    1,
    ...liveData.topProdutos.map((prod) => prod.receita)
  );

  const comp = liveData.kpis.comparativoPeriodoPercent;

  return (
    <main className="space-y-6">
      <AdminNav />

      {/* Barra Superior de Filtros Responsiva */}
      <header className="flex flex-col gap-4 border-b border-slate-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-cyan-400">
              {liveData.staff.restauranteNome} • Plano{" "}
              {liveData.staff.plano.toUpperCase()}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <span>Ao Vivo (Realtime)</span>
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Dashboard Financeira Executiva
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PERIOD_OPTIONS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPeriod(key)}
              className={`min-h-9 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                liveData.periodo.key === key
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700"
              }`}
            >
              {label}
            </button>
          ))}

          {liveData.periodo.key === "custom" ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="Data inicial"
                className="h-9 rounded-lg border border-slate-800 bg-[#111827] px-2 text-xs text-slate-200"
              />
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="Data final"
                className="h-9 rounded-lg border border-slate-800 bg-[#111827] px-2 text-xs text-slate-200"
              />
              <button
                type="button"
                onClick={() => applyPeriod("custom")}
                className="h-9 rounded-lg bg-cyan-500 px-3 text-xs font-semibold text-slate-950"
              >
                Aplicar
              </button>
            </div>
          ) : null}

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void refetchKpis()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-800 bg-[#111827] px-3 text-xs font-semibold text-slate-200 hover:border-cyan-500/50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-cyan-400 ${
                refreshing ? "animate-spin" : ""
              }`}
            />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            onClick={() =>
              printHtmlInHiddenIframe(buildDashboardResumoHtml(liveData))
            }
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-800 bg-[#111827] px-3 text-xs font-semibold text-slate-200 hover:border-emerald-500/50"
          >
            <Printer className="h-3.5 w-3.5 text-emerald-400" />
            <span>Imprimir Resumo</span>
          </button>
        </div>
      </header>

      {/* Faixa Principal — 4 KPIs Executivos */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Faturamento Recebido (Regime de Caixa) + Saldo em Aberto */}
        <article className="rounded-2xl border border-emerald-500/30 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Faturamento Recebido (Caixa)</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-emerald-400 sm:text-3xl">
            {formatCurrencyBRL(liveData.kpis.faturamentoBruto)}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {comp !== null ? (
              <span
                className={`rounded-md px-1.5 py-0.5 font-semibold ${
                  comp >= 0
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-rose-500/15 text-rose-300"
                }`}
              >
                {comp >= 0 ? `+${comp.toFixed(1)}%` : `${comp.toFixed(1)}%`} vs.
                período anterior
              </span>
            ) : (
              <span className="text-slate-500">Regime de caixa real</span>
            )}
            <span className="font-medium text-amber-300">
              Em aberto:{" "}
              {formatCurrencyBRL(liveData.kpis.consumoEmAbertoSalao)}
            </span>
          </div>
        </article>

        {/* Card 2: Ticket Médio por Mesa */}
        <article className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ticket Médio por Mesa</span>
            <TrendingUp className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-white sm:text-3xl">
            {formatCurrencyBRL(liveData.kpis.ticketMedioMesa)}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              {liveData.kpis.totalSessoesAtendidas} mesas •{" "}
              {liveData.kpis.totalPedidos} pedidos
            </span>
            <span className="inline-flex items-center gap-1 text-cyan-300">
              <Clock className="h-3 w-3" />
              {Math.round(liveData.kpis.tempoMedioGiroMinutos)} min giro
            </span>
          </div>
        </article>

        {/* Card 3: Receita & Conversão IA (Upsell) */}
        <article className="rounded-2xl border border-cyan-500/30 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs text-cyan-300">
            <span>Receita & Conversão IA (Upsell)</span>
            <Sparkles className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-cyan-400 sm:text-3xl">
            {formatCurrencyBRL(liveData.kpis.receitaIncrementalIa)}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span
              className={`rounded-md px-1.5 py-0.5 font-semibold ${
                liveData.kpis.taxaConversaoIaPercent >= 18
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-cyan-500/15 text-cyan-300"
              }`}
            >
              Conversão: {liveData.kpis.taxaConversaoIaPercent.toFixed(1)}%
            </span>
            <span className="text-slate-400">
              Meta: &gt; 18% ({liveData.kpis.pedidosComIa} pedidos)
            </span>
          </div>
        </article>

        {/* Card 4: Operação de Salão & Cancelamentos */}
        <article className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Operação Salão & Cancelamentos</span>
            <Activity className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-white sm:text-3xl">
            {liveData.kpis.mesasAtivasAgora}{" "}
            <span className="text-base font-medium text-slate-400">
              / {liveData.kpis.totalMesasAtivas} mesas
            </span>
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-emerald-300">Ocupadas agora</span>
            <span
              className={
                liveData.kpis.totalCancelamentos > 0
                  ? "font-semibold text-rose-300"
                  : "text-slate-400"
              }
            >
              Cancelados ({liveData.kpis.totalCancelamentos}):{" "}
              {formatCurrencyBRL(liveData.kpis.totalCanceladoReais)}
            </span>
          </div>
        </article>
      </section>

      {/* Faixa Secundária — Conciliação por Meio de Pagamento */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Conciliação por Meio de Pagamento Presencial (PIX, Débito, Crédito e
          Dinheiro)
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {liveData.meiosPagamento.map((item) => {
            const style = MEIO_STYLE[item.meio];
            const Icon = style.icon;
            return (
              <div
                key={item.meio}
                className="rounded-2xl border border-slate-800 bg-[#111827] p-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">
                    {item.label}
                  </span>
                  <Icon className={`h-4 w-4 ${style.badgeClass}`} />
                </div>
                <p className="mt-2 text-lg font-bold text-white sm:text-xl">
                  {formatCurrencyBRL(item.total)}
                </p>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{item.quantidade} recebimentos</span>
                  <span className={`font-semibold ${style.badgeClass}`}>
                    {item.percentual.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${style.barClass}`}
                    style={{ width: `${Math.min(100, item.percentual)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Cápsulas de Diagnóstico Executivo IA */}
      <section className="rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-cyan-500/10 via-[#111827] to-emerald-500/10 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              Analista Executivo IA — Diagnósticos Acionáveis
            </h2>
          </div>
          {!liveData.staff.iaUpsellAtiva ? (
            <Link
              href="/painel/admin/equipe"
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              Ativar no Plano Pro / Enterprise
            </Link>
          ) : null}
        </div>

        {!liveData.staff.iaUpsellAtiva ? (
          <p className="mt-3 text-xs text-slate-300">
            Seu restaurante está no plano Start. Faça upgrade para o ComandaX Pro
            ou Enterprise para desbloquear o Chef IA de Upsell e os diagnósticos
            executivos automáticos.
          </p>
        ) : loadingInsights ? (
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="h-28 animate-pulse rounded-xl bg-slate-800/70" />
            <div className="h-28 animate-pulse rounded-xl bg-slate-800/70" />
            <div className="h-28 animate-pulse rounded-xl bg-slate-800/70" />
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {insights.map((capsule) => (
              <article
                key={capsule.titulo}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#090E1A]/90 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-white">
                      {capsule.titulo}
                    </h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        IMPACT_BADGE[capsule.impacto]
                      }`}
                    >
                      {capsule.impacto}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    {capsule.diagnostico}
                  </p>
                </div>
                <p className="mt-3 border-t border-slate-800 pt-2 text-[11px] font-medium text-emerald-300">
                  Ação: {capsule.acao_recomendada}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Gráficos & Rankings: Vendas por Hora + Top 5 Produtos */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <BarChart3 className="h-4 w-4 text-cyan-400" />
              <span>Faturamento & Pedidos por Hora (Horário de Brasília)</span>
            </h2>
            <span className="text-xs text-slate-400">
              {liveData.kpis.totalPedidos} pedidos válidos
            </span>
          </div>

          <div className="mt-5 overflow-x-auto">
            {mounted ? (
              <svg
                viewBox="0 0 620 200"
                className="h-52 w-full min-w-[460px]"
                role="img"
                aria-label="Gráfico de vendas por hora"
              >
                <defs>
                  <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#06B6D4" />
                  </linearGradient>
                </defs>
                {liveData.vendasPorHora.map((point, idx) => {
                  const barWidth = 32;
                  const gap = 14;
                  const x = 16 + idx * (barWidth + gap);
                  const height = Math.max(
                    6,
                    Math.round((point.receita / maxReceitaHora) * 135)
                  );
                  const y = 165 - height;
                  const tooltipText = `${point.hora}: ${point.pedidos} pedidos (${formatCurrencyBRL(
                    point.receita
                  )})`;
                  return (
                    <g key={point.hora}>
                      <title>{tooltipText}</title>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={height}
                        rx={6}
                        fill="url(#barGrad)"
                        opacity={point.receita > 0 ? 0.95 : 0.2}
                      />
                      <text
                        x={x + barWidth / 2}
                        y={186}
                        textAnchor="middle"
                        fill="#94A3B8"
                        fontSize="11"
                      >
                        {point.hora}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div className="h-52 w-full animate-pulse rounded-xl bg-slate-800/40" />
            )}
          </div>
        </div>

        {/* Top 5 Produtos por Faturamento */}
        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
          <h2 className="text-sm font-semibold text-white">
            Top 5 Produtos Mais Vendidos (Receita)
          </h2>
          {liveData.topProdutos.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">
              Sem vendas registradas no período selecionado.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {liveData.topProdutos.map((prod, idx) => (
                <div key={prod.produtoId} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-200">
                      {idx + 1}. {prod.nome}
                    </span>
                    <span className="shrink-0 font-semibold text-emerald-400">
                      {prod.quantidade} un • {formatCurrencyBRL(prod.receita)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                      style={{
                        width: `${Math.max(
                          6,
                          Math.round((prod.receita / maxReceitaProduto) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Auditoria de Cancelamentos */}
      <section className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <span>Log de Auditoria de Cancelamentos</span>
          </h2>
          <span className="text-xs font-semibold text-rose-300">
            Total cancelado:{" "}
            {formatCurrencyBRL(liveData.kpis.totalCanceladoReais)}
          </span>
        </div>

        {liveData.cancelamentos.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">
            Nenhum cancelamento registrado neste período.
          </p>
        ) : (
          <div className="mt-4 grid gap-2.5 md:grid-cols-2">
            {liveData.cancelamentos.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white">
                    {formatMesaLabel(item.mesaNumero)}{" "}
                    {item.clienteNome ? `• ${item.clienteNome}` : ""}
                  </p>
                  <p className="truncate text-slate-400">
                    {item.observacoes || "Sem justificativa informada"}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold text-rose-300">
                    {formatCurrencyBRL(item.valorCancelado)}
                  </p>
                  <span className="text-[11px] text-amber-300">
                    {new Date(item.createdAt).toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
