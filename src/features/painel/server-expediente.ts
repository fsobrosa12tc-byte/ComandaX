import "server-only";

import { revalidatePath } from "next/cache";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { MeioPagamentoCaixa } from "@/types/database.types";
import type { StaffContext } from "./types";

export interface ResumoExpediente {
  restauranteId: string;
  restauranteNome: string;
  janelaInicioIso: string;
  mesasAbertasCount: number;
  mesasAtendidasCount: number;
  totalPedidos: number;
  sequenciaAtual: number;
  ticketMedio: number;
  faturamentoTotal: number;
  porMeioPagamento: Record<MeioPagamentoCaixa | "nao_informado", number>;
}

export async function carregarResumoExpedienteCore(
  staff: StaffContext
): Promise<ResumoExpediente> {
  const admin = createAdminSupabaseClient();
  const janelaInicioIso = new Date(
    Date.now() - 18 * 60 * 60 * 1000
  ).toISOString();

  let sequenciaAtual = 0;
  const restRes = await admin
    .from("restaurantes")
    .select("sequencia_pedido_atual")
    .eq("id", staff.restauranteId)
    .maybeSingle();

  if (!restRes.error && restRes.data) {
    sequenciaAtual = Number(restRes.data.sequencia_pedido_atual ?? 0);
  }

  const [abertasRes, encerradasRes, pedidosTurnoRes, pagamentosRes] =
    await Promise.all([
      admin
        .from("sessoes_mesa")
        .select("id", { count: "exact", head: true })
        .eq("restaurante_id", staff.restauranteId)
        .eq("status", "ativa"),
      admin
        .from("sessoes_mesa")
        .select("id, meio_pagamento_caixa, valor_total, encerrada_em")
        .eq("restaurante_id", staff.restauranteId)
        .eq("status", "encerrada")
        .gte("encerrada_em", janelaInicioIso),
      admin
        .from("pedidos")
        .select("id", { count: "exact", head: true })
        .eq("restaurante_id", staff.restauranteId)
        .neq("status", "cancelado")
        .gte("created_at", janelaInicioIso),
      admin
        .from("pagamentos_sessao")
        .select("sessao_mesa_id, meio_pagamento, valor_recebido")
        .eq("restaurante_id", staff.restauranteId)
        .gte("created_at", janelaInicioIso),
    ]);

  const porMeioPagamento: Record<MeioPagamentoCaixa | "nao_informado", number> = {
    credito: 0,
    debito: 0,
    pix: 0,
    dinheiro: 0,
    nao_informado: 0,
  };

  let faturamentoTotal = 0;
  const sessoesComPagamentoRegistrado = new Set<string>();

  if (!pagamentosRes.error && pagamentosRes.data) {
    for (const pag of pagamentosRes.data) {
      const val = Number(pag.valor_recebido ?? 0);
      faturamentoTotal += val;
      sessoesComPagamentoRegistrado.add(pag.sessao_mesa_id);
      porMeioPagamento[pag.meio_pagamento] += val;
    }
  }

  const encerradas = encerradasRes.data ?? [];

  for (const sessao of encerradas) {
    if (sessoesComPagamentoRegistrado.has(sessao.id)) {
      continue;
    }
    const val = Number(sessao.valor_total ?? 0);
    faturamentoTotal += val;
    const meio = sessao.meio_pagamento_caixa;
    if (
      meio === "credito" ||
      meio === "debito" ||
      meio === "pix" ||
      meio === "dinheiro"
    ) {
      porMeioPagamento[meio] += val;
    } else {
      porMeioPagamento.nao_informado += val;
    }
  }

  const mesasAtendidasCount = encerradas.length;
  const ticketMedio =
    mesasAtendidasCount > 0 ? faturamentoTotal / mesasAtendidasCount : 0;
  const totalPedidosTurno = pedidosTurnoRes.count ?? 0;

  return {
    restauranteId: staff.restauranteId,
    restauranteNome: staff.restauranteNome,
    janelaInicioIso,
    mesasAbertasCount: abertasRes.count ?? 0,
    mesasAtendidasCount,
    totalPedidos: sequenciaAtual > 0 ? sequenciaAtual : totalPedidosTurno,
    sequenciaAtual,
    ticketMedio: Number(ticketMedio.toFixed(2)),
    faturamentoTotal: Number(faturamentoTotal.toFixed(2)),
    porMeioPagamento: {
      credito: Number(porMeioPagamento.credito.toFixed(2)),
      debito: Number(porMeioPagamento.debito.toFixed(2)),
      pix: Number(porMeioPagamento.pix.toFixed(2)),
      dinheiro: Number(porMeioPagamento.dinheiro.toFixed(2)),
      nao_informado: Number(porMeioPagamento.nao_informado.toFixed(2)),
    },
  };
}

export async function encerrarExpedienteCore(
  staff: StaffContext,
  confirmarComMesasAbertas: boolean
): Promise<
  | {
      ok: true;
      data: {
        encerradoEm: string;
        resumo: ResumoExpediente;
        migrationPendente: boolean;
      };
    }
  | {
      ok: false;
      statusCode: number;
      error: string;
      mesasAbertasCount?: number;
    }
> {
  const resumo = await carregarResumoExpedienteCore(staff);

  if (resumo.mesasAbertasCount > 0 && !confirmarComMesasAbertas) {
    return {
      ok: false,
      statusCode: 409,
      mesasAbertasCount: resumo.mesasAbertasCount,
      error: `Existem ${resumo.mesasAbertasCount} mesa(s) ainda aberta(s). Confirme se deseja encerrar o expediente mesmo assim.`,
    };
  }

  const admin = createAdminSupabaseClient();
  let migrationPendente = false;

  const { error: resetError } = await admin
    .from("restaurantes")
    .update({ sequencia_pedido_atual: 0 })
    .eq("id", staff.restauranteId);

  if (resetError) {
    console.warn("[ENCERRAR EXPEDIENTE RESET SEQ]", resetError.message);
    migrationPendente = true;
  }

  revalidatePath("/painel/caixa");
  revalidatePath("/painel/cozinha");

  return {
    ok: true,
    data: {
      encerradoEm: new Date().toISOString(),
      resumo,
      migrationPendente,
    },
  };
}
