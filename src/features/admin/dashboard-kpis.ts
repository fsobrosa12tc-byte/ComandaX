import "server-only";

import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { MeioPagamentoCaixa } from "@/types/database.types";
import type {
  AdminStaffContext,
  CancelamentoAuditItem,
  DashboardBootstrapData,
  DashboardPeriodKey,
  MeioPagamentoPoint,
  VendaPorHoraPoint,
} from "./types";

const MEIO_LABEL: Record<MeioPagamentoCaixa, string> = {
  pix: "PIX",
  debito: "Cartão de Débito",
  credito: "Cartão de Crédito",
  dinheiro: "Dinheiro",
};

const SAO_PAULO_TZ = "America/Sao_Paulo";
const DAY_MS = 24 * 60 * 60 * 1000;

function formatDateYmdSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function resolveDashboardDateRange(
  key: DashboardPeriodKey,
  fromParam?: string,
  toParam?: string
): {
  fromIso: string;
  toIso: string;
  prevFromIso: string;
  prevToIso: string;
  dias: number;
  fromDate: string;
  toDate: string;
} {
  const now = new Date();
  const hojeYmd = formatDateYmdSaoPaulo(now);

  let start: Date;
  let end: Date;

  if (key === "hoje") {
    start = new Date(`${hojeYmd}T00:00:00.000-03:00`);
    end = now;
  } else if (key === "7d") {
    const startRef = new Date(now.getTime() - 6 * DAY_MS);
    const startYmd = formatDateYmdSaoPaulo(startRef);
    start = new Date(`${startYmd}T00:00:00.000-03:00`);
    end = now;
  } else if (key === "custom" && fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam)) {
    start = new Date(`${fromParam}T00:00:00.000-03:00`);
    const validTo =
      toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam) ? toParam : fromParam;
    end = new Date(`${validTo}T23:59:59.999-03:00`);
    if (end.getTime() < start.getTime()) {
      end = new Date(`${fromParam}T23:59:59.999-03:00`);
    }
  } else {
    const startRef = new Date(now.getTime() - 29 * DAY_MS);
    const startYmd = formatDateYmdSaoPaulo(startRef);
    start = new Date(`${startYmd}T00:00:00.000-03:00`);
    end = now;
  }

  const durationMs = Math.max(DAY_MS, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(start.getTime() - durationMs);
  const dias = Math.max(1, Math.ceil(durationMs / DAY_MS));

  return {
    fromIso: start.toISOString(),
    toIso: end.toISOString(),
    prevFromIso: prevStart.toISOString(),
    prevToIso: prevEnd.toISOString(),
    dias,
    fromDate: formatDateYmdSaoPaulo(start),
    toDate: formatDateYmdSaoPaulo(end),
  };
}

export async function computeDashboardKpis(
  staff: AdminStaffContext,
  params?: { period?: string; from?: string; to?: string }
): Promise<DashboardBootstrapData> {
  const periodKey: DashboardPeriodKey =
    params?.period === "hoje" ||
    params?.period === "7d" ||
    params?.period === "30d" ||
    params?.period === "custom"
      ? params.period
      : "30d";

  const range = resolveDashboardDateRange(periodKey, params?.from, params?.to);

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : await createServerSupabaseClient();

  const [
    mesasRes,
    sessoesPeriodoRes,
    sessoesAnterioresRes,
    sessoesAtivasRes,
    pedidosPeriodoRes,
    itensPeriodoRes,
    produtosRes,
    pagamentosPeriodoRes,
    pagamentosAnterioresRes,
    auditoriaCancelRes,
  ] = await Promise.all([
    db
      .from("mesas")
      .select("id, numero_identificador, status, ativa")
      .eq("restaurante_id", staff.restauranteId),
    db
      .from("sessoes_mesa")
      .select(
        "id, mesa_id, aberta_em, encerrada_em, status, meio_pagamento_caixa, valor_total"
      )
      .eq("restaurante_id", staff.restauranteId)
      .eq("status", "encerrada")
      .gte("encerrada_em", range.fromIso)
      .lte("encerrada_em", range.toIso),
    db
      .from("sessoes_mesa")
      .select("id, valor_total")
      .eq("restaurante_id", staff.restauranteId)
      .eq("status", "encerrada")
      .gte("encerrada_em", range.prevFromIso)
      .lte("encerrada_em", range.prevToIso),
    db
      .from("sessoes_mesa")
      .select("id")
      .eq("restaurante_id", staff.restauranteId)
      .eq("status", "ativa"),
    db
      .from("pedidos")
      .select(
        "id, mesa_id, cliente_nome_opcional, status, valor_total, observacao_geral, created_at"
      )
      .eq("restaurante_id", staff.restauranteId)
      .gte("created_at", range.fromIso)
      .lte("created_at", range.toIso)
      .order("created_at", { ascending: false }),
    db
      .from("pedido_itens")
      .select(
        "pedido_id, produto_id, nome_produto_snapshot, quantidade, subtotal, origem_ia_upsell"
      )
      .eq("restaurante_id", staff.restauranteId)
      .gte("created_at", range.fromIso)
      .lte("created_at", range.toIso),
    db
      .from("produtos")
      .select("id, nome")
      .eq("restaurante_id", staff.restauranteId),
    db
      .from("pagamentos_sessao")
      .select("id, sessao_mesa_id, meio_pagamento, valor_recebido, created_at")
      .eq("restaurante_id", staff.restauranteId)
      .gte("created_at", range.fromIso)
      .lte("created_at", range.toIso),
    db
      .from("pagamentos_sessao")
      .select("sessao_mesa_id, valor_recebido")
      .eq("restaurante_id", staff.restauranteId)
      .gte("created_at", range.prevFromIso)
      .lte("created_at", range.prevToIso),
    db
      .from("auditoria_cancelamentos")
      .select("id, pedido_id, sessao_mesa_id, motivo, valor_cancelado, created_at")
      .eq("restaurante_id", staff.restauranteId)
      .gte("created_at", range.fromIso)
      .lte("created_at", range.toIso)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const mesas = mesasRes.data ?? [];
  const sessoesEncerradas = sessoesPeriodoRes.data ?? [];
  const sessoesAtivasAgoraIds = (sessoesAtivasRes.data ?? []).map((s) => s.id);
  const pedidos = pedidosPeriodoRes.data ?? [];
  const itens = itensPeriodoRes.data ?? [];

  const mesaNumeroMap = new Map(
    mesas.map((m) => [m.id, m.numero_identificador])
  );
  const produtoNomeMap = new Map(
    (produtosRes.data ?? []).map((p) => [p.id, p.nome])
  );

  const mesasCadastradasAtivas = mesas.filter((m) => m.ativa !== false);
  const mesasAtivasAgora = mesasCadastradasAtivas.filter(
    (m) => m.status === "ocupada" || m.status === "fechamento_solicitado"
  ).length;
  const totalMesasAtivas = mesasCadastradasAtivas.length;

  // 1. Regime de Caixa Real + Quebra por Meio de Pagamento
  const pagamentosPeriodo =
    !pagamentosPeriodoRes.error && pagamentosPeriodoRes.data
      ? pagamentosPeriodoRes.data
      : [];
  const sessoesComPagamentoPeriodo = new Set(
    pagamentosPeriodo.map((p) => p.sessao_mesa_id)
  );

  // Evita dupla contagem caso uma sessão encerrada neste período tenha tido todos os seus pagamentos em `pagamentos_sessao`
  const closedSessaoIdsSemPagNoPeriodo = sessoesEncerradas
    .filter((s) => !sessoesComPagamentoPeriodo.has(s.id))
    .map((s) => s.id);

  const sessoesComPagamentoHistorico = new Set<string>();
  if (closedSessaoIdsSemPagNoPeriodo.length > 0 && !pagamentosPeriodoRes.error) {
    const { data: pagHist } = await db
      .from("pagamentos_sessao")
      .select("sessao_mesa_id")
      .eq("restaurante_id", staff.restauranteId)
      .in("sessao_mesa_id", closedSessaoIdsSemPagNoPeriodo);

    for (const row of pagHist ?? []) {
      sessoesComPagamentoHistorico.add(row.sessao_mesa_id);
    }
  }

  const meiosBase: Record<
    MeioPagamentoCaixa,
    { total: number; quantidade: number }
  > = {
    pix: { total: 0, quantidade: 0 },
    debito: { total: 0, quantidade: 0 },
    credito: { total: 0, quantidade: 0 },
    dinheiro: { total: 0, quantidade: 0 },
  };

  let faturamentoBruto = 0;

  for (const pag of pagamentosPeriodo) {
    const val = Number(pag.valor_recebido ?? 0);
    faturamentoBruto += val;
    if (meiosBase[pag.meio_pagamento]) {
      meiosBase[pag.meio_pagamento].total += val;
      meiosBase[pag.meio_pagamento].quantidade += 1;
    }
  }

  for (const sessao of sessoesEncerradas) {
    if (
      sessoesComPagamentoPeriodo.has(sessao.id) ||
      sessoesComPagamentoHistorico.has(sessao.id)
    ) {
      continue;
    }
    const val = Number(sessao.valor_total ?? 0);
    faturamentoBruto += val;
    if (sessao.meio_pagamento_caixa && meiosBase[sessao.meio_pagamento_caixa]) {
      meiosBase[sessao.meio_pagamento_caixa].total += val;
      meiosBase[sessao.meio_pagamento_caixa].quantidade += 1;
    }
  }

  faturamentoBruto = Number(faturamentoBruto.toFixed(2));

  // Comparativo com período equivalente anterior
  const pagamentosAnteriores =
    !pagamentosAnterioresRes.error && pagamentosAnterioresRes.data
      ? pagamentosAnterioresRes.data
      : [];
  const sessoesComPagAnterior = new Set(
    pagamentosAnteriores.map((p) => p.sessao_mesa_id)
  );
  let faturamentoAnterior = 0;
  for (const p of pagamentosAnteriores) {
    faturamentoAnterior += Number(p.valor_recebido ?? 0);
  }
  for (const s of sessoesAnterioresRes.data ?? []) {
    if (!sessoesComPagAnterior.has(s.id)) {
      faturamentoAnterior += Number(s.valor_total ?? 0);
    }
  }
  const comparativoPeriodoPercent =
    faturamentoAnterior > 0
      ? Number(
          (
            ((faturamentoBruto - faturamentoAnterior) / faturamentoAnterior) *
            100
          ).toFixed(1)
        )
      : null;

  // 2. Consumo em Aberto no Salão Agora (mesas ocupadas neste instante)
  let consumoEmAbertoSalao = 0;
  if (sessoesAtivasAgoraIds.length > 0) {
    const [{ data: pedidosAbertos }, { data: pagValorAtivos, error: pagAtivoErr }] =
      await Promise.all([
        db
          .from("pedidos")
          .select("id")
          .eq("restaurante_id", staff.restauranteId)
          .in("sessao_mesa_id", sessoesAtivasAgoraIds)
          .neq("status", "cancelado"),
        db
          .from("pagamentos_sessao")
          .select("valor_recebido")
          .eq("restaurante_id", staff.restauranteId)
          .in("sessao_mesa_id", sessoesAtivasAgoraIds)
          .eq("tipo", "parcial_valor"),
      ]);

    const pedidosAbertosIds = (pedidosAbertos ?? []).map((p) => p.id);
    let somaItensNaoPagos = 0;

    if (pedidosAbertosIds.length > 0) {
      const withValorPago = await db
        .from("pedido_itens")
        .select("subtotal, pago, valor_pago")
        .eq("restaurante_id", staff.restauranteId)
        .in("pedido_id", pedidosAbertosIds);

      if (withValorPago.error) {
        const withPago = await db
          .from("pedido_itens")
          .select("subtotal, pago")
          .eq("restaurante_id", staff.restauranteId)
          .in("pedido_id", pedidosAbertosIds);

        if (withPago.error) {
          const fallback = await db
            .from("pedido_itens")
            .select("subtotal")
            .eq("restaurante_id", staff.restauranteId)
            .in("pedido_id", pedidosAbertosIds);
          for (const r of fallback.data ?? []) {
            somaItensNaoPagos += Number(r.subtotal ?? 0);
          }
        } else {
          for (const r of withPago.data ?? []) {
            if (!r.pago) {
              somaItensNaoPagos += Number(r.subtotal ?? 0);
            }
          }
        }
      } else {
        for (const r of withValorPago.data ?? []) {
          const sub = Number(r.subtotal ?? 0);
          const pagoVal = Number(r.valor_pago ?? (r.pago ? sub : 0));
          somaItensNaoPagos += Math.max(0, sub - pagoVal);
        }
      }
    }

    const totalPagoValorAtivos =
      !pagAtivoErr && pagValorAtivos
        ? pagValorAtivos.reduce(
            (acc, r) => acc + Number(r.valor_recebido ?? 0),
            0
          )
        : 0;

    consumoEmAbertoSalao = Math.max(
      0,
      Number((somaItensNaoPagos - totalPagoValorAtivos).toFixed(2))
    );
  }

  // 3. Ticket Médio Real por Mesa atendida & Tempo Médio de Giro
  const sessoesAtendidasIds = new Set([
    ...sessoesEncerradas.map((s) => s.id),
    ...pagamentosPeriodo.map((p) => p.sessao_mesa_id),
  ]);
  const totalSessoesAtendidas = sessoesAtendidasIds.size;

  const ticketMedioMesa =
    totalSessoesAtendidas > 0
      ? Number((faturamentoBruto / totalSessoesAtendidas).toFixed(2))
      : 0;

  let somaMinutos = 0;
  let countDuracao = 0;
  for (const s of sessoesEncerradas) {
    if (s.encerrada_em) {
      const diff =
        (new Date(s.encerrada_em).getTime() - new Date(s.aberta_em).getTime()) /
        60000;
      if (diff > 0) {
        somaMinutos += diff;
        countDuracao += 1;
      }
    }
  }
  const tempoMedioGiroMinutos =
    countDuracao > 0 ? Number((somaMinutos / countDuracao).toFixed(1)) : 0;

  // 4. IA Upsell & Pedidos Válidos
  const pedidosValidos = pedidos.filter((p) => p.status !== "cancelado");
  const pedidosValidosSet = new Set(pedidosValidos.map((p) => p.id));

  const pedidoValorMap = new Map<string, number>();
  const pedidosComIaIds = new Set<string>();
  let receitaIncrementalIa = 0;

  for (const item of itens) {
    if (!pedidosValidosSet.has(item.pedido_id)) continue;
    const sub = Number(item.subtotal ?? 0);
    pedidoValorMap.set(
      item.pedido_id,
      (pedidoValorMap.get(item.pedido_id) ?? 0) + sub
    );
    if (item.origem_ia_upsell) {
      pedidosComIaIds.add(item.pedido_id);
      receitaIncrementalIa += sub;
    }
  }

  const pedidosComIaCount = pedidosValidos.filter((p) =>
    pedidosComIaIds.has(p.id)
  ).length;
  const taxaConversaoIaPercent =
    pedidosValidos.length > 0
      ? Number(((pedidosComIaCount / pedidosValidos.length) * 100).toFixed(1))
      : 0;
  receitaIncrementalIa = Number(receitaIncrementalIa.toFixed(2));

  // 5. Meios de Pagamento (PIX, Débito, Crédito, Dinheiro)
  const somaMeios = Object.values(meiosBase).reduce(
    (acc, m) => acc + m.total,
    0
  );
  const meiosPagamento: MeioPagamentoPoint[] = (
    ["pix", "debito", "credito", "dinheiro"] as MeioPagamentoCaixa[]
  ).map((meio) => ({
    meio,
    label: MEIO_LABEL[meio],
    total: Number(meiosBase[meio].total.toFixed(2)),
    quantidade: meiosBase[meio].quantidade,
    percentual:
      somaMeios > 0
        ? Number(((meiosBase[meio].total / somaMeios) * 100).toFixed(1))
        : 0,
  }));

  // 6. Vendas por Hora em America/Sao_Paulo
  const saoPauloHourFormatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TZ,
    hour: "2-digit",
    hour12: false,
  });
  const horasMap = new Map<number, { pedidos: number; receita: number }>();
  for (let h = 11; h <= 23; h++) {
    horasMap.set(h, { pedidos: 0, receita: 0 });
  }
  for (const pedido of pedidosValidos) {
    const parsedHour = Number(
      saoPauloHourFormatter.format(new Date(pedido.created_at))
    );
    const h = Number.isFinite(parsedHour) ? parsedHour % 24 : 0;
    const curr = horasMap.get(h) ?? { pedidos: 0, receita: 0 };
    curr.pedidos += 1;
    curr.receita +=
      pedidoValorMap.get(pedido.id) ?? Number(pedido.valor_total ?? 0);
    horasMap.set(h, curr);
  }
  const vendasPorHora: VendaPorHoraPoint[] = [...horasMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([h, stats]) => ({
      hora: `${String(h).padStart(2, "0")}h`,
      pedidos: stats.pedidos,
      receita: Number(stats.receita.toFixed(2)),
    }));

  // 7. Top 5 Produtos Mais Vendidos (Ordenados por Faturamento Real no Período)
  const prodStats = new Map<
    string,
    { nome: string; quantidade: number; receita: number }
  >();
  for (const item of itens) {
    if (!pedidosValidosSet.has(item.pedido_id)) continue;
    const nomeAtual =
      produtoNomeMap.get(item.produto_id) ??
      item.nome_produto_snapshot ??
      "Produto";
    const curr = prodStats.get(item.produto_id) ?? {
      nome: nomeAtual,
      quantidade: 0,
      receita: 0,
    };
    curr.quantidade += item.quantidade;
    curr.receita += Number(item.subtotal ?? 0);
    prodStats.set(item.produto_id, curr);
  }

  const topProdutos = [...prodStats.entries()]
    .sort((a, b) => b[1].receita - a[1].receita || b[1].quantidade - a[1].quantidade)
    .slice(0, 5)
    .map(([produtoId, stats]) => ({
      produtoId,
      nome: stats.nome,
      quantidade: stats.quantidade,
      receita: Number(stats.receita.toFixed(2)),
    }));

  // 8. Auditoria de Cancelamentos (auditoria_cancelamentos + pedidos cancelados)
  const auditoriaRows = auditoriaCancelRes.data ?? [];
  const canceladosPedidos = pedidos.filter((p) => p.status === "cancelado");
  const pedidosCanceladosMap = new Map(canceladosPedidos.map((p) => [p.id, p]));
  const canceladosJaAuditados = new Set(
    auditoriaRows
      .map((a) => a.pedido_id)
      .filter((id): id is string => Boolean(id))
  );

  const cancelamentosLista: CancelamentoAuditItem[] = [
    ...auditoriaRows.map((a) => {
      const pRel = a.pedido_id ? pedidosCanceladosMap.get(a.pedido_id) : undefined;
      return {
        id: a.id,
        mesaNumero: pRel ? (mesaNumeroMap.get(pRel.mesa_id) ?? "—") : "—",
        clienteNome: pRel?.cliente_nome_opcional ?? null,
        observacoes: a.motivo,
        valorCancelado: Number(a.valor_cancelado ?? 0),
        createdAt: a.created_at,
      };
    }),
    ...canceladosPedidos
      .filter((p) => !canceladosJaAuditados.has(p.id))
      .map((p) => ({
        id: p.id,
        mesaNumero: mesaNumeroMap.get(p.mesa_id) ?? "—",
        clienteNome: p.cliente_nome_opcional,
        observacoes: p.observacao_geral,
        valorCancelado: Number(p.valor_total ?? 0),
        createdAt: p.created_at,
      })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const totalCanceladoReais = Number(
    cancelamentosLista
      .reduce((acc, c) => acc + c.valorCancelado, 0)
      .toFixed(2)
  );

  return {
    staff,
    periodo: {
      key: periodKey,
      dias: range.dias,
      from: range.fromDate,
      to: range.toDate,
    },
    kpis: {
      faturamentoBruto,
      comparativoPeriodoPercent,
      consumoEmAbertoSalao,
      ticketMedioMesa,
      totalSessoesAtendidas,
      mesasAtivasAgora,
      totalMesasAtivas,
      tempoMedioGiroMinutos,
      taxaConversaoIaPercent,
      receitaIncrementalIa,
      totalPedidos: pedidosValidos.length,
      pedidosComIa: pedidosComIaCount,
      totalCanceladoReais,
      totalCancelamentos: cancelamentosLista.length,
    },
    vendasPorHora,
    topProdutos,
    meiosPagamento,
    cancelamentos: cancelamentosLista.slice(0, 15),
  };
}
