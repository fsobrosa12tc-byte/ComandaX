"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Printer,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  formatCurrencyBRL,
  formatNumeroPedidoCurto,
} from "@/features/mesa/format";
import { escapeHtml, printHtmlInHiddenIframe } from "@/lib/print/iframe-print";
import type { ResumoExpediente } from "../server-expediente";

interface FechamentoExpedienteModalProps {
  onClose: () => void;
  onSuccessReset: (mensagem: string) => void;
}

function buildRelatorioExpedienteHtml(params: {
  resumo: ResumoExpediente;
  formato: "80mm" | "a4";
  encerradoEmIso: string;
}): string {
  const { resumo, formato, encerradoEmIso } = params;
  const pageCss =
    formato === "80mm"
      ? "@page { size: 80mm auto; margin: 3mm; } body { width: 72mm; margin: 0 auto; font-size: 11.5px; }"
      : "@page { size: A4 portrait; margin: 14mm; } body { max-width: 175mm; margin: 0 auto; font-size: 13px; }";

  const dataStr = new Date(encerradoEmIso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Fechamento de Turno - ${escapeHtml(resumo.restauranteNome)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      background: #ffffff;
      color: #000000;
      font-family: "Courier New", Courier, monospace;
      line-height: 1.4;
    }
    ${pageCss}
    .center { text-align: center; }
    .title { font-size: 1.15em; font-weight: 900; }
    .box { border: 2px solid #000000; padding: 6px; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; }
    .total { border-top: 2px solid #000000; padding-top: 5px; margin-top: 6px; font-size: 1.12em; font-weight: 900; }
    .divider { margin: 8px 0; border-top: 1px dashed #000000; }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">${escapeHtml(resumo.restauranteNome.toUpperCase())}</div>
    <div><strong>CONFERÊNCIA DE FECHAMENTO DE TURNO</strong></div>
    <div>Emissão: ${escapeHtml(dataStr)}</div>
  </div>

  <div class="box">
    <div class="row"><span>Pedidos no Turno:</span><strong>${resumo.totalPedidos} (${formatNumeroPedidoCurto(
      Math.min(1, resumo.totalPedidos)
    )} a ${formatNumeroPedidoCurto(resumo.totalPedidos)})</strong></div>
    <div class="row"><span>Mesas Atendidas:</span><strong>${resumo.mesasAtendidasCount}</strong></div>
    <div class="row"><span>Ticket Médio:</span><strong>${escapeHtml(
      formatCurrencyBRL(resumo.ticketMedio)
    )}</strong></div>
  </div>

  <div><strong>CONFERÊNCIA POR MEIO PRESENCIAL:</strong></div>
  <div class="row"><span>Crédito (Maquininha):</span><span>${escapeHtml(
    formatCurrencyBRL(resumo.porMeioPagamento.credito)
  )}</span></div>
  <div class="row"><span>Débito (Maquininha):</span><span>${escapeHtml(
    formatCurrencyBRL(resumo.porMeioPagamento.debito)
  )}</span></div>
  <div class="row"><span>Pix:</span><span>${escapeHtml(
    formatCurrencyBRL(resumo.porMeioPagamento.pix)
  )}</span></div>
  <div class="row"><span>Dinheiro:</span><span>${escapeHtml(
    formatCurrencyBRL(resumo.porMeioPagamento.dinheiro)
  )}</span></div>
  ${
    resumo.porMeioPagamento.nao_informado > 0
      ? `<div class="row"><span>Encerramento Direto Salão:</span><span>${escapeHtml(
          formatCurrencyBRL(resumo.porMeioPagamento.nao_informado)
        )}</span></div>`
      : ""
  }

  <div class="row total">
    <span>FATURAMENTO CONFERIDO:</span>
    <span>${escapeHtml(formatCurrencyBRL(resumo.faturamentoTotal))}</span>
  </div>

  <div class="divider"></div>
  <div class="center">
    <div>Sequência zerada para #Pedido Nº 001 no próximo expediente.</div>
    <div>ComandaX • Marks AI • Conferência Gerencial Interna</div>
  </div>
</body>
</html>`;
}

export function FechamentoExpedienteModal({
  onClose,
  onSuccessReset,
}: FechamentoExpedienteModalProps) {
  const [resumo, setResumo] = useState<ResumoExpediente | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [encerradoData, setEncerradoData] = useState<{
    encerradoEm: string;
    resumo: ResumoExpediente;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmarAbertas, setConfirmarAbertas] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/caixa/encerrar-expediente", {
      method: "GET",
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((payload: { ok?: boolean; error?: string; data?: ResumoExpediente }) => {
        if (!active) return;
        if (!payload.ok || !payload.data) {
          setErrorMessage(
            payload.error ?? "Erro ao carregar resumo do expediente."
          );
          return;
        }
        setResumo(payload.data);
      })
      .catch(() => {
        if (!active) return;
        setErrorMessage("Falha de conexão ao carregar conferência do turno.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleEncerrarExpediente = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/caixa/encerrar-expediente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmarComMesasAbertas: confirmarAbertas,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
          encerradoEm: string;
          resumo: ResumoExpediente;
          migrationPendente?: boolean;
        };
      };

      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMessage(
          payload.error ?? "Não foi possível encerrar o expediente."
        );
        return;
      }

      setEncerradoData({
        encerradoEm: payload.data.encerradoEm,
        resumo: payload.data.resumo,
      });
      setResumo(payload.data.resumo);
      onSuccessReset(
        payload.data.migrationPendente
          ? "Expediente conferido! Execute a migration 003 no Supabase para zerar sequencia_pedido_atual no banco."
          : "Expediente encerrado e sequência zerada para #Pedido Nº 001!"
      );
    } catch {
      setErrorMessage("Falha de conexão ao encerrar expediente.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeResumo = encerradoData?.resumo ?? resumo;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Conferência e encerramento de expediente"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#090E1A] shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Fechamento de Caixa & Expediente
              </h2>
              <p className="text-xs text-slate-400">
                Conferência gerencial presencial • Zera contador #Pedido Nº 001
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar conferência de expediente"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="space-y-3 py-6">
              <div className="h-20 animate-pulse rounded-xl bg-[#111827]" />
              <div className="h-32 animate-pulse rounded-xl bg-[#111827]" />
            </div>
          ) : activeResumo ? (
            <>
              {encerradoData ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-medium text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Expediente encerrado com sucesso! O primeiro pedido do próximo
                    turno será <strong>#Pedido Nº 001</strong>.
                  </span>
                </div>
              ) : null}

              {!encerradoData && activeResumo.mesasAbertasCount > 0 ? (
                <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                  <div className="flex items-center gap-2 font-semibold text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Atenção: {activeResumo.mesasAbertasCount} mesa(s) ainda em
                      aberto neste momento
                    </span>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-amber-100">
                    <input
                      type="checkbox"
                      checked={confirmarAbertas}
                      onChange={(e) => setConfirmarAbertas(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-500 accent-amber-500"
                    />
                    <span>
                      Estou ciente e desejo zerar a sequência / encerrar o
                      expediente mesmo assim.
                    </span>
                  </label>
                </div>
              ) : null}

              {/* KPIs do Turno */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3">
                  <p className="text-[11px] text-slate-400">Pedidos no Turno</p>
                  <p className="mt-1 text-lg font-bold text-white">
                    {activeResumo.totalPedidos}
                  </p>
                  <p className="text-[10px] text-cyan-400">
                    {activeResumo.totalPedidos > 0
                      ? `${formatNumeroPedidoCurto(1)} até ${formatNumeroPedidoCurto(
                          activeResumo.totalPedidos
                        )}`
                      : "Sem pedidos"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3">
                  <p className="text-[11px] text-slate-400">Mesas Fechadas</p>
                  <p className="mt-1 text-lg font-bold text-white">
                    {activeResumo.mesasAtendidasCount}
                  </p>
                  <p className="text-[10px] text-slate-400">últimas 18h</p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3">
                  <p className="text-[11px] text-slate-400">Ticket Médio</p>
                  <p className="mt-1 text-base font-bold text-emerald-400">
                    {formatCurrencyBRL(activeResumo.ticketMedio)}
                  </p>
                </div>
              </div>

              {/* Quebra por Meio Presencial */}
              <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Conferência por Meio de Pagamento Presencial
                </p>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-300">
                    <span>Crédito (Maquininha)</span>
                    <span className="font-semibold text-white">
                      {formatCurrencyBRL(activeResumo.porMeioPagamento.credito)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Débito (Maquininha)</span>
                    <span className="font-semibold text-white">
                      {formatCurrencyBRL(activeResumo.porMeioPagamento.debito)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Pix</span>
                    <span className="font-semibold text-white">
                      {formatCurrencyBRL(activeResumo.porMeioPagamento.pix)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Dinheiro</span>
                    <span className="font-semibold text-white">
                      {formatCurrencyBRL(activeResumo.porMeioPagamento.dinheiro)}
                    </span>
                  </div>
                  {activeResumo.porMeioPagamento.nao_informado > 0 ? (
                    <div className="flex justify-between text-slate-400">
                      <span>Liberação Direta no Salão</span>
                      <span className="font-semibold text-slate-200">
                        {formatCurrencyBRL(
                          activeResumo.porMeioPagamento.nao_informado
                        )}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-slate-800 pt-2.5 text-sm font-bold text-emerald-400">
                    <span>Faturamento Total Conferido</span>
                    <span>
                      {formatCurrencyBRL(activeResumo.faturamentoTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {errorMessage ? (
            <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {errorMessage}
            </p>
          ) : null}
        </div>

        <footer className="space-y-2 border-t border-slate-800 px-5 py-4">
          {activeResumo ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  printHtmlInHiddenIframe(
                    buildRelatorioExpedienteHtml({
                      resumo: activeResumo,
                      formato: "80mm",
                      encerradoEmIso:
                        encerradoData?.encerradoEm ?? new Date().toISOString(),
                    })
                  )
                }
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#111827] px-3 text-xs font-semibold text-slate-200 hover:border-cyan-500/50"
              >
                <Printer className="h-3.5 w-3.5 text-cyan-400" />
                <span>Imprimir Relatório (80mm)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printHtmlInHiddenIframe(
                    buildRelatorioExpedienteHtml({
                      resumo: activeResumo,
                      formato: "a4",
                      encerradoEmIso:
                        encerradoData?.encerradoEm ?? new Date().toISOString(),
                    })
                  )
                }
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#111827] px-3 text-xs font-semibold text-slate-200 hover:border-cyan-500/50"
              >
                <Printer className="h-3.5 w-3.5 text-emerald-400" />
                <span>Imprimir Relatório (A4)</span>
              </button>
            </div>
          ) : null}

          {!encerradoData ? (
            <button
              type="button"
              disabled={
                loading ||
                submitting ||
                !activeResumo ||
                (activeResumo.mesasAbertasCount > 0 && !confirmarAbertas)
              }
              onClick={() => void handleEncerrarExpediente()}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500"
            >
              <Lock className="h-4 w-4" />
              <span>
                {submitting
                  ? "Encerrando expediente..."
                  : "Confirmar Encerramento & Zerar Sequência"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Concluir
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
