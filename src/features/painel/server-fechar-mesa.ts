import "server-only";

import { revalidatePath } from "next/cache";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  MeioPagamentoCaixa,
  ModoFechamentoConta,
} from "@/types/database.types";
import { getAuthenticatedStaffContext } from "./data";

export interface FecharMesaStaffInput {
  mesaId: string;
  sessaoMesaId?: string | null;
  meioPagamentoCaixa?: MeioPagamentoCaixa | null;
  modoFechamento?: ModoFechamentoConta | null;
  qtdPessoasDivisao?: number | null;
  valorBase?: number | null;
  ajusteGerencial?: number | null;
}

export async function resolveEquipeUsuarioIdForRestaurante(
  userId: string,
  restauranteId: string
): Promise<string | null> {
  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("equipe_usuarios")
    .select("id")
    .eq("user_id", userId)
    .eq("restaurante_id", restauranteId)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();

  return data?.id ?? null;
}

export async function fecharMesaStaffCore(
  input: FecharMesaStaffInput
): Promise<
  | { ok: true; data: { valorFinal: number; sessoesEncerradas: number } }
  | { ok: false; statusCode: number; error: string }
> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) {
    return {
      ok: false,
      statusCode: 401,
      error: "Sessão de staff não autenticada.",
    };
  }

  const admin = createAdminSupabaseClient();

  const { data: mesa, error: mesaFetchError } = await admin
    .from("mesas")
    .select("id, restaurante_id, sessao_atual_id")
    .eq("id", input.mesaId)
    .maybeSingle();

  if (mesaFetchError || !mesa) {
    return { ok: false, statusCode: 404, error: "Mesa não encontrada." };
  }

  if (!staff.isMaster && mesa.restaurante_id !== staff.restauranteId) {
    return {
      ok: false,
      statusCode: 403,
      error: "Acesso negado: mesa pertence a outro restaurante.",
    };
  }

  const equipeUsuarioId =
    mesa.restaurante_id === staff.restauranteId
      ? (staff.equipeUsuarioId ??
        (await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          mesa.restaurante_id
        )))
      : await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          mesa.restaurante_id
        );

  const { data: sessoesAtivas } = await admin
    .from("sessoes_mesa")
    .select("id, valor_total")
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("mesa_id", mesa.id)
    .eq("status", "ativa");

  const sessaoIds = (sessoesAtivas ?? []).map((s) => s.id);
  if (input.sessaoMesaId && !sessaoIds.includes(input.sessaoMesaId)) {
    sessaoIds.push(input.sessaoMesaId);
  }

  let valorBaseCalculado =
    typeof input.valorBase === "number" && Number.isFinite(input.valorBase)
      ? input.valorBase
      : 0;

  if (input.valorBase == null && sessaoIds.length > 0) {
    const { data: pedidosRows } = await admin
      .from("pedidos")
      .select("valor_total, status")
      .eq("restaurante_id", mesa.restaurante_id)
      .in("sessao_mesa_id", sessaoIds)
      .neq("status", "cancelado");

    valorBaseCalculado = (pedidosRows ?? []).reduce(
      (acc, row) => acc + Number(row.valor_total || 0),
      0
    );
  }

  const ajuste =
    typeof input.ajusteGerencial === "number" &&
    Number.isFinite(input.ajusteGerencial)
      ? input.ajusteGerencial
      : 0;
  const valorFinal = Math.max(
    0,
    Number((valorBaseCalculado + ajuste).toFixed(2))
  );
  const nowIso = new Date().toISOString();

  // Verifica se já houve pagamentos parciais e coleta itens ainda abertos nesta sessão
  let valorJaPagoParcial = 0;
  let openItens: Array<{ id: string; subtotal: number }> = [];

  if (sessaoIds.length > 0) {
    const [{ data: pagPrevios, error: pagPrevErr }, { data: pedidosAtivos }] =
      await Promise.all([
        admin
          .from("pagamentos_sessao")
          .select("valor_recebido")
          .eq("restaurante_id", mesa.restaurante_id)
          .in("sessao_mesa_id", sessaoIds),
        admin
          .from("pedidos")
          .select("id")
          .eq("restaurante_id", mesa.restaurante_id)
          .in("sessao_mesa_id", sessaoIds)
          .neq("status", "cancelado"),
      ]);

    if (!pagPrevErr && pagPrevios) {
      valorJaPagoParcial = pagPrevios.reduce(
        (acc, p) => acc + Number(p.valor_recebido ?? 0),
        0
      );
    }

    const pedidoIds = (pedidosAtivos ?? []).map((p) => p.id);
    if (pedidoIds.length > 0) {
      const { data: openItensRows, error: openErr } = await admin
        .from("pedido_itens")
        .select("id, subtotal")
        .eq("restaurante_id", mesa.restaurante_id)
        .in("pedido_id", pedidoIds)
        .eq("pago", false);

      if (!openErr && openItensRows) {
        openItens = openItensRows.map((i) => ({
          id: i.id,
          subtotal: Number(i.subtotal),
        }));
      }
    }
  }

  const openItensIds = openItens.map((i) => i.id);

  const valorTotalSessaoConsolidado = Number(
    (valorJaPagoParcial + valorFinal).toFixed(2)
  );

  // 1. Encerra todas as sessões ativas desta mesa atomicamente
  const { data: encerradasRows, error: sessaoError } = await admin
    .from("sessoes_mesa")
    .update({
      status: "encerrada",
      encerrada_em: nowIso,
      encerrada_por_usuario_id: equipeUsuarioId,
      ...(input.modoFechamento ? { modo_fechamento: input.modoFechamento } : {}),
      ...(input.qtdPessoasDivisao !== undefined
        ? { qtd_pessoas_divisao: input.qtdPessoasDivisao }
        : {}),
      ...(input.meioPagamentoCaixa
        ? { meio_pagamento_caixa: input.meioPagamentoCaixa }
        : {}),
      itens_selecionados_fechamento: null,
      subtotal: Number((valorJaPagoParcial + valorBaseCalculado).toFixed(2)),
      desconto_gerencial:
        ajuste < 0 ? Number(Math.abs(ajuste).toFixed(2)) : 0,
      acrescimo_gerencial: ajuste > 0 ? Number(ajuste.toFixed(2)) : 0,
      valor_total: valorTotalSessaoConsolidado,
    })
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("mesa_id", mesa.id)
    .eq("status", "ativa")
    .select("id");

  if (sessaoError) {
    console.error("[FECHAR MESA SESSOES ERROR]", sessaoError);
    return {
      ok: false,
      statusCode: 500,
      error: `Erro ao encerrar sessão da mesa: ${sessaoError.message}`,
    };
  }

  // Quita itens ainda abertos e registra auditoria em pagamentos_sessao (se migration 004/005 ativa)
  if (openItens.length > 0) {
    const itemUpdates = await Promise.all(
      openItens.map((item) =>
        admin
          .from("pedido_itens")
          .update({ pago: true, pago_em: nowIso, valor_pago: item.subtotal })
          .eq("restaurante_id", mesa.restaurante_id)
          .eq("id", item.id)
      )
    );
    if (itemUpdates.some((res) => res.error)) {
      await admin
        .from("pedido_itens")
        .update({ pago: true, pago_em: nowIso })
        .eq("restaurante_id", mesa.restaurante_id)
        .in("id", openItensIds);
    }
  }

  const targetSessaoId =
    input.sessaoMesaId ?? encerradasRows?.[0]?.id ?? sessaoIds[0] ?? null;
  if (
    targetSessaoId &&
    input.meioPagamentoCaixa &&
    (valorFinal > 0 || openItensIds.length > 0)
  ) {
    await admin.from("pagamentos_sessao").insert({
      restaurante_id: mesa.restaurante_id,
      sessao_mesa_id: targetSessaoId,
      mesa_id: mesa.id,
      tipo: "integral",
      meio_pagamento: input.meioPagamentoCaixa,
      valor_recebido: valorFinal,
      itens_pagos_ids: openItensIds,
      recebido_por_usuario_id: equipeUsuarioId,
    });
  }

  // 2. Retorna a mesa imediatamente para 'livre' e limpa sessao_atual_id
  const { error: mesaError } = await admin
    .from("mesas")
    .update({
      status: "livre",
      sessao_atual_id: null,
    })
    .eq("id", mesa.id)
    .eq("restaurante_id", mesa.restaurante_id);

  if (mesaError) {
    console.error("[FECHAR MESA UPDATE ERROR]", mesaError);
    return {
      ok: false,
      statusCode: 500,
      error: `Sessão encerrada, mas houve falha ao liberar a mesa: ${mesaError.message}`,
    };
  }

  // 3. Marca todos os chamados pendentes desta mesa/sessões como atendidos
  const chamadosFilter =
    sessaoIds.length > 0
      ? `mesa_id.eq.${mesa.id},sessao_mesa_id.in.(${sessaoIds.join(",")})`
      : `mesa_id.eq.${mesa.id}`;

  await admin
    .from("chamados_garcom")
    .update({
      status: "atendido",
      atendido_por_usuario_id: equipeUsuarioId,
      atendido_em: nowIso,
    })
    .eq("restaurante_id", mesa.restaurante_id)
    .or(chamadosFilter)
    .eq("status", "pendente");

  revalidatePath("/painel/caixa");
  revalidatePath("/painel/salao");

  return {
    ok: true,
    data: {
      valorFinal,
      sessoesEncerradas: encerradasRows?.length ?? 0,
    },
  };
}
