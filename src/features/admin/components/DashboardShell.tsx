"use client";

import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  DollarSign,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatCurrencyBRL } from "@/features/mesa/format";
import type { InsightCapsule } from "@/services/ai/schemas";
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

export function DashboardShell({ data }: DashboardShellProps) {
  const router = useRouter();
  const [customFrom, setCustomFrom] = useState(data.periodo.from);
  const [customTo, setCustomTo] = useState(data.periodo.to);
  const [insights, setInsights] = useState<InsightCapsule[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const maxReceitaHora = Math.max(
    1,
    ...data.vendasPorHora.map((point) => point.receita)
  );
  const maxQtdProduto = Math.max(
    1,
    ...data.topProdutos.map((prod) => prod.quantidade)
  );

  useEffect(() => {
    if (!data.staff.iaUpsellAtiva) return;

    const controller = new AbortController();
    setLoadingInsights(true);

    const horariosPico = [...data.vendasPorHora]
      .sort((a, b) => b.pedidos - a.pedidos)
      .slice(0, 3)
      .map((p) => ({ faixaHora: p.hora, totalPedidos: p.pedidos }));

    fetch("/api/ai/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        periodoDias: data.periodo.dias,
        metricas: {
          periodoDias: data.periodo.dias,
          horariosPico,
          topItens: data.topProdutos.slice(0, 5).map((p) => ({
            nome: p.nome,
            quantidadeVendida: p.quantidade,
            receitaTotal: p.receita,
          })),
          totalPedidos: data.kpis.totalPedidos,
          pedidosComIaUpsell: data.kpis.pedidosComIa,
          taxaConversaoIaPercent: data.kpis.taxaConversaoIaPercent,
          tempoMedioMesaMinutos: data.kpis.tempoMedioGiroMinutos,
          ticketMedioReais: data.kpis.ticketMedioMesa,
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
  }, [data]);

  const applyPeriod = (key: DashboardPeriodKey) => {
    if (key === "custom") {
      router.push(
        `/painel/dashboard?period=custom&from=${customFrom}&to=${customTo}`
      );
      return;
    }
    router.push(`/painel/dashboard?period=${key}`);
  };

  return (
    <main className="space-y-6">
      <AdminNav />

      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-cyan-400">
            {data.staff.restauranteNome} • Plano {data.staff.plano.toUpperCase()}
          </span>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Dashboard Executiva
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PERIOD_OPTIONS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPeriod(key)}
              className={`min-h-9 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                data.periodo.key === key
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700"
              }`}
            >
              {label}
            </button>
          ))}

          {data.periodo.key === "custom" ? (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 rounded-lg border border-slate-800 bg-[#111827] px-2 text-xs text-slate-200"
              />
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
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
        </div>
      </header>

      {/* Cards de KPIs no Topo */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Faturamento Bruto</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-white">
            {formatCurrencyBRL(data.kpis.faturamentoBruto)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ticket Médio / Mesa</span>
            <TrendingUp className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-white">
            {formatCurrencyBRL(data.kpis.ticketMedioMesa)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Mesas Ativas Agora</span>
            <Activity className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-emerald-400">
            {data.kpis.mesasAtivasAgora}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tempo Médio Giro</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-white">
            {Math.round(data.kpis.tempoMedioGiroMinutos)} min
          </p>
        </div>

        <div className="rounded-2xl border border-cyan-500/30 bg-[#111827] p-4">
          <div className="flex items-center justify-between text-xs text-cyan-300">
            <span>Conversão IA (Upsell)</span>
            <Sparkles className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-cyan-400">
            {data.kpis.taxaConversaoIaPercent.toFixed(1)}%
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Meta: &gt; 18%</p>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-[#111827] p-4">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>Receita Incremental IA</span>
            <Sparkles className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2.5 text-xl font-bold text-emerald-400">
            {formatCurrencyBRL(data.kpis.receitaIncrementalIa)}
          </p>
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
          {!data.staff.iaUpsellAtiva ? (
            <Link
              href="/painel/admin/equipe"
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              Ativar no Plano Pro / Enterprise
            </Link>
          ) : null}
        </div>

        {!data.staff.iaUpsellAtiva ? (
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

      {/* Gráficos Interativos SVG: Vendas por Hora + Meios de Pagamento */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <BarChart3 className="h-4 w-4 text-cyan-400" />
              <span>Vendas por Hora / Turno</span>
            </h2>
            <span className="text-xs text-slate-400">
              {data.kpis.totalPedidos} pedidos válidos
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
                {data.vendasPorHora.map((point, idx) => {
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

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
          <h2 className="text-sm font-semibold text-white">
            Meios de Pagamento (Caixa)
          </h2>
          <div className="mt-4 space-y-3.5">
            {data.meiosPagamento.map((item) => (
              <div key={item.meio}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    {item.label} ({item.quantidade})
                  </span>
                  <span className="text-slate-400">
                    {formatCurrencyBRL(item.total)} • {item.percentual}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                    style={{ width: `${Math.min(100, item.percentual)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Top 10 Produtos + Auditoria de Cancelamentos */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
          <h2 className="text-sm font-semibold text-white">
            Top 10 Produtos Mais Vendidos
          </h2>
          {data.topProdutos.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">
              Sem vendas registradas no período selecionado.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {data.topProdutos.map((prod, idx) => (
                <div key={prod.produtoId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-slate-200">
                      {idx + 1}. {prod.nome}
                    </span>
                    <span className="shrink-0 text-slate-400">
                      {prod.quantidade} un • {formatCurrencyBRL(prod.receita)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.round(
                          (prod.quantidade / maxQtdProduto) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <span>Log de Auditoria de Cancelamentos</span>
          </h2>
          {data.cancelamentos.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">
              Nenhum cancelamento registrado neste período.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.cancelamentos.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">
                      Mesa {item.mesaNumero}{" "}
                      {item.clienteNome ? `• ${item.clienteNome}` : ""}
                    </p>
                    <p className="text-slate-400">
                      {item.observacoes || "Sem justificativa informada"}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-amber-300">
                    {new Date(item.createdAt).toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
