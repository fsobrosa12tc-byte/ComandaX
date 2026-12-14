import "server-only";

import { revalidatePath } from "next/cache";
import { sanitizeFirstName } from "@/features/mesa/format";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { MeioPagamentoCaixa } from "@/types/database.types";
import { getAuthenticatedStaffContext } from "./data";
import {
  fecharMesaStaffCore,
  resolveEquipeUsuarioIdForRestaurante,
} from "./server-fechar-mesa";

export interface ReceberParcialInput {
  mesaId: string;
  sessaoMesaId: string;
  tipo?: "parcial_itens" | "parcial_valor";
  itensIds?: string[];
  qtdPessoasDivisao?: number;
  valorRecebido?: number;
  meioPagamento: MeioPagamentoCaixa;
  pagadorNome?: string | null;
  encerrarSeZerar?: boolean;
}

export async function receberParcialCaixaCore(
  input: ReceberParcialInput
): Promise<
  | {
      ok: true;
      data: {
        parcial: boolean;
        tudoPago: boolean;
        mesaLiberada: boolean;
        valorRecebido: number;
        itensPagosCount: number;
        itensRestantesCount: number;
        saldoRestante: number;
      };
    }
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

  if (
    !staff.isMaster &&
    staff.role !== "owner" &&
    staff.role !== "gerente" &&
    staff.role !== "caixa"
  ) {
    return {
      ok: false,
      statusCode: 403,
      error: "Permissão insuficiente para registrar recebimentos no caixa.",
    };
  }

  const tipo = input.tipo ?? "parcial_itens";

  if (
    tipo === "parcial_itens" &&
    (!Array.isArray(input.itensIds) || input.itensIds.length === 0)
  ) {
    return {
      ok: false,
      statusCode: 400,
      error: "Selecione ao menos 1 item em aberto para receber.",
    };
  }

  if (
    tipo === "parcial_valor" &&
    (typeof input.valorRecebido !== "number" ||
      !Number.isFinite(input.valorRecebido) ||
      input.valorRecebido <= 0)
  ) {
    return {
      ok: false,
      statusCode: 400,
      error: "Informe um valor de cota válido maior que zero.",
    };
  }

  const admin = createAdminSupabaseClient();

  const { data: sessao, error: sessaoErr } = await admin
    .from("sessoes_mesa")
    .select("id, restaurante_id, mesa_id, status")
    .eq("id", input.sessaoMesaId)
    .eq("mesa_id", input.mesaId)
    .eq("status", "ativa")
    .maybeSingle();

  if (sessaoErr || !sessao) {
    return {
      ok: false,
      statusCode: 404,
      error: "Sessão ativa da mesa não encontrada.",
    };
  }

  if (!staff.isMaster && sessao.restaurante_id !== staff.restauranteId) {
    return {
      ok: false,
      statusCode: 403,
      error: "Acesso negado à sessão de outro restaurante.",
    };
  }

  const { data: pedidosRows } = await admin
    .from("pedidos")
    .select("id, status")
    .eq("restaurante_id", sessao.restaurante_id)
    .eq("sessao_mesa_id", sessao.id)
    .neq("status", "cancelado");

  const pedidoIds = (pedidosRows ?? []).map((p) => p.id);
  if (pedidoIds.length === 0) {
    return {
      ok: false,
      statusCode: 409,
      error: "Nenhum pedido ativo encontrado nesta sessão.",
    };
  }

  let hasValorPagoColumn = true;
  let itensRows: Array<{
    id: string;
    subtotal: number;
    pago: boolean;
    valor_pago?: number | null;
  }> | null = null;

  const [itensWithValorPagoRes, pagValorPrevRes] = await Promise.all([
    admin
      .from("pedido_itens")
      .select("id, subtotal, pago, valor_pago")
      .eq("restaurante_id", sessao.restaurante_id)
      .in("pedido_id", pedidoIds),
    admin
      .from("pagamentos_sessao")
      .select("valor_recebido")
      .eq("restaurante_id", sessao.restaurante_id)
      .eq("sessao_mesa_id", sessao.id)
      .eq("tipo", "parcial_valor"),
  ]);

  if (itensWithValorPagoRes.error) {
    hasValorPagoColumn = false;
    const itensFallbackRes = await admin
      .from("pedido_itens")
      .select("id, subtotal, pago")
      .eq("restaurante_id", sessao.restaurante_id)
      .in("pedido_id", pedidoIds);

    if (itensFallbackRes.error) {
      console.error("[RECEBER PARCIAL SELECT ITENS ERROR]", itensFallbackRes.error);
      return {
        ok: false,
        statusCode: 500,
        error:
          "Estrutura de pagamento parcial não encontrada no banco. Execute a migration 004_pagamento_parcial_itens.sql.",
      };
    }
    itensRows = itensFallbackRes.data;
  } else {
    itensRows = itensWithValorPagoRes.data;
  }

  const todosItens = (itensRows ?? []).map((item) => {
    const subtotalNum = Number(item.subtotal);
    const valorPagoAtual = hasValorPagoColumn
      ? Math.min(
          subtotalNum,
          Math.max(
            0,
            Number(item.valor_pago ?? (item.pago ? subtotalNum : 0))
          )
        )
      : item.pago
        ? subtotalNum
        : 0;
    const saldoAberto = Math.max(
      0,
      Number((subtotalNum - valorPagoAtual).toFixed(2))
    );
    return {
      id: item.id,
      subtotal: subtotalNum,
      pago: Boolean(item.pago) || saldoAberto <= 0.01,
      valorPagoAtual,
      saldoAberto,
    };
  });

  const totalPagoValorAntes =
    !pagValorPrevRes.error && pagValorPrevRes.data
      ? Number(
          pagValorPrevRes.data
            .reduce((acc, p) => acc + Number(p.valor_recebido ?? 0), 0)
            .toFixed(2)
        )
      : 0;

  const nowIso = new Date().toISOString();
  const pagadorNomeLimpo = sanitizeFirstName(input.pagadorNome);
  const equipeUsuarioId =
    sessao.restaurante_id === staff.restauranteId
      ? (staff.equipeUsuarioId ??
        (await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          sessao.restaurante_id
        )))
      : await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          sessao.restaurante_id
        );

  let valorRecebido = 0;
  let paidIds: string[] = [];
  let itensRestantesCount = 0;
  let saldoRestante = 0;

  if (tipo === "parcial_valor") {
    const somaNaoPagos = todosItens.reduce(
      (acc, item) => acc + item.saldoAberto,
      0
    );
    const saldoAntes = Math.max(
      0,
      Number((somaNaoPagos - totalPagoValorAntes).toFixed(2))
    );

    if (saldoAntes <= 0.01) {
      return {
        ok: false,
        statusCode: 409,
        error: "Não há mais saldo em aberto nesta mesa.",
      };
    }

    valorRecebido = Math.min(
      saldoAntes,
      Number((input.valorRecebido ?? 0).toFixed(2))
    );
    saldoRestante = Math.max(
      0,
      Number((saldoAntes - valorRecebido).toFixed(2))
    );
    const zerouSaldo = saldoRestante <= 0.01;
    if (zerouSaldo) {
      saldoRestante = 0;
      const itensEmAberto = todosItens.filter((i) => i.saldoAberto > 0.01);
      paidIds = itensEmAberto.map((i) => i.id);
      itensRestantesCount = 0;
      if (itensEmAberto.length > 0) {
        if (hasValorPagoColumn) {
          await Promise.all(
            itensEmAberto.map((item) =>
              admin
                .from("pedido_itens")
                .update({
                  pago: true,
                  valor_pago: item.subtotal,
                  pago_em: nowIso,
                  pagador_nome: pagadorNomeLimpo,
                })
                .eq("restaurante_id", sessao.restaurante_id)
                .eq("id", item.id)
            )
          );
        } else {
          await admin
            .from("pedido_itens")
            .update({
              pago: true,
              pago_em: nowIso,
              pagador_nome: pagadorNomeLimpo,
            })
            .eq("restaurante_id", sessao.restaurante_id)
            .in("id", paidIds);
        }
      }
    } else {
      itensRestantesCount = todosItens.filter((i) => i.saldoAberto > 0.01).length;
    }

    const { error: pagInsertErr } = await admin
      .from("pagamentos_sessao")
      .insert({
        restaurante_id: sessao.restaurante_id,
        sessao_mesa_id: sessao.id,
        mesa_id: sessao.mesa_id,
        tipo: "parcial_valor",
        meio_pagamento: input.meioPagamento,
        valor_recebido: valorRecebido,
        itens_pagos_ids: [],
        pagador_nome: pagadorNomeLimpo,
        recebido_por_usuario_id: equipeUsuarioId,
      });

    if (pagInsertErr) {
      console.error("[PAGAMENTOS_SESSAO PARCIAL_VALOR ERROR]", pagInsertErr);
      return {
        ok: false,
        statusCode: 500,
        error:
          "Não foi possível gravar pagamento parcial (verifique se a migration 004_pagamento_parcial_itens.sql foi executada).",
      };
    }
  } else {
    const selectedSet = new Set(input.itensIds ?? []);
    const itensParaPagar = todosItens.filter(
      (item) => selectedSet.has(item.id) && item.saldoAberto > 0.01
    );

    if (itensParaPagar.length === 0) {
      return {
        ok: false,
        statusCode: 409,
        error:
          "Os itens selecionados já estão pagos ou não pertencem à comanda.",
      };
    }

    paidIds = itensParaPagar.map((item) => item.id);
    const totalSelecionadosAberto = Number(
      itensParaPagar.reduce((acc, item) => acc + item.saldoAberto, 0).toFixed(2)
    );
    const qtdPessoas = Math.max(
      1,
      Math.min(20, Math.floor(input.qtdPessoasDivisao ?? 1))
    );

    if (
      typeof input.valorRecebido === "number" &&
      Number.isFinite(input.valorRecebido) &&
      input.valorRecebido > 0
    ) {
      valorRecebido = Math.min(
        totalSelecionadosAberto,
        Number(input.valorRecebido.toFixed(2))
      );
    } else {
      valorRecebido =
        qtdPessoas > 1
          ? Math.min(
              totalSelecionadosAberto,
              Number((totalSelecionadosAberto / qtdPessoas).toFixed(2))
            )
          : totalSelecionadosAberto;
    }

    const isPagamentoParcialDeItens =
      valorRecebido < totalSelecionadosAberto - 0.01;
    if ((qtdPessoas > 1 || isPagamentoParcialDeItens) && !hasValorPagoColumn) {
      return {
        ok: false,
        statusCode: 409,
        error:
          "Execute a migration 005_divisao_itens_pessoas.sql no Supabase para habilitar divisão parcial de itens por N pessoas.",
      };
    }

    const ratio =
      totalSelecionadosAberto > 0
        ? valorRecebido / totalSelecionadosAberto
        : 0;
    let allocated = 0;
    const itemUpdates = itensParaPagar.map((item, idx) => {
      const isLast = idx === itensParaPagar.length - 1;
      const parcelaItem = isLast
        ? Math.min(
            item.saldoAberto,
            Math.max(0, Number((valorRecebido - allocated).toFixed(2)))
          )
        : Math.min(
            item.saldoAberto,
            Number((item.saldoAberto * ratio).toFixed(2))
          );
      allocated = Number((allocated + parcelaItem).toFixed(2));

      const newValorPagoRaw = Number(
        (item.valorPagoAtual + parcelaItem).toFixed(2)
      );
      const quitado = newValorPagoRaw >= item.subtotal - 0.01;
      const newValorPago = quitado
        ? item.subtotal
        : Math.min(item.subtotal, newValorPagoRaw);

      return {
        id: item.id,
        newValorPago,
        quitado,
      };
    });

    // 1. Atualiza valor_pago (e pago=true somente quando quitado >= subtotal - 0.01)
    if (hasValorPagoColumn) {
      const updateResults = await Promise.all(
        itemUpdates.map((upd) =>
          admin
            .from("pedido_itens")
            .update({
              valor_pago: upd.newValorPago,
              pago: upd.quitado,
              ...(upd.quitado
                ? { pago_em: nowIso, pagador_nome: pagadorNomeLimpo }
                : {}),
            })
            .eq("restaurante_id", sessao.restaurante_id)
            .eq("id", upd.id)
        )
      );
      const failed = updateResults.find((r) => r.error);
      if (failed?.error) {
        console.error(
          "[RECEBER PARCIAL UPDATE VALOR_PAGO ERROR]",
          failed.error
        );
        return {
          ok: false,
          statusCode: 500,
          error: `Erro ao atualizar pagamento dos itens: ${failed.error.message}`,
        };
      }
    } else {
      const { error: updateItensErr } = await admin
        .from("pedido_itens")
        .update({
          pago: true,
          pago_em: nowIso,
          pagador_nome: pagadorNomeLimpo,
        })
        .eq("restaurante_id", sessao.restaurante_id)
        .in("id", paidIds);

      if (updateItensErr) {
        console.error("[RECEBER PARCIAL UPDATE ITENS ERROR]", updateItensErr);
        return {
          ok: false,
          statusCode: 500,
          error: `Erro ao marcar itens como pagos: ${updateItensErr.message}`,
        };
      }
    }

    const updatedById = new Map(itemUpdates.map((u) => [u.id, u]));
    let somaSaldoItensApos = 0;
    let remainingOpenCount = 0;
    for (const item of todosItens) {
      const upd = updatedById.get(item.id);
      const vpApos = upd ? upd.newValorPago : item.valorPagoAtual;
      const saldoItemApos = Math.max(
        0,
        Number((item.subtotal - vpApos).toFixed(2))
      );
      if (saldoItemApos > 0.01) {
        somaSaldoItensApos += saldoItemApos;
        remainingOpenCount += 1;
      }
    }

    saldoRestante = Math.max(
      0,
      Number((somaSaldoItensApos - totalPagoValorAntes).toFixed(2))
    );
    if (saldoRestante <= 0.01) saldoRestante = 0;
    itensRestantesCount = saldoRestante <= 0.01 ? 0 : remainingOpenCount;

    // 2. Insere auditoria financeira em pagamentos_sessao com o valor exato recebido
    const { error: pagInsertErr } = await admin
      .from("pagamentos_sessao")
      .insert({
        restaurante_id: sessao.restaurante_id,
        sessao_mesa_id: sessao.id,
        mesa_id: sessao.mesa_id,
        tipo: saldoRestante <= 0.01 ? "integral" : "parcial_itens",
        meio_pagamento: input.meioPagamento,
        valor_recebido: valorRecebido,
        itens_pagos_ids: paidIds,
        pagador_nome: pagadorNomeLimpo,
        recebido_por_usuario_id: equipeUsuarioId,
      });

    if (pagInsertErr) {
      console.warn("[PAGAMENTOS_SESSAO INSERT WARN]", pagInsertErr.message);
    }
  }

  // 3. Limpa solicitação pendente e fecha chamados de fechamento desta etapa
  await Promise.all([
    admin
      .from("sessoes_mesa")
      .update({
        solicitacao_fechamento: null,
        itens_selecionados_fechamento: null,
      })
      .eq("id", sessao.id)
      .eq("restaurante_id", sessao.restaurante_id),
    admin
      .from("chamados_garcom")
      .update({
        status: "atendido",
        atendido_por_usuario_id: equipeUsuarioId,
        atendido_em: nowIso,
      })
      .eq("restaurante_id", sessao.restaurante_id)
      .eq("mesa_id", sessao.mesa_id)
      .eq("tipo", "fechamento_conta")
      .eq("status", "pendente"),
  ]);

  const tudoPago = saldoRestante <= 0.01;
  const shouldEncerrarSeZerar = input.encerrarSeZerar ?? true;
  let mesaLiberada = false;

  if (tudoPago && shouldEncerrarSeZerar) {
    const closeRes = await fecharMesaStaffCore({
      mesaId: sessao.mesa_id,
      sessaoMesaId: sessao.id,
      meioPagamentoCaixa: input.meioPagamento,
      modoFechamento: tipo === "parcial_valor" ? "igualitario" : "por_itens",
      valorBase: 0,
      ajusteGerencial: 0,
    });
    if (closeRes.ok) {
      mesaLiberada = true;
    }
  } else {
    await admin
      .from("mesas")
      .update({
        status: "ocupada",
        sessao_atual_id: sessao.id,
      })
      .eq("id", sessao.mesa_id)
      .eq("restaurante_id", sessao.restaurante_id);
  }

  revalidatePath("/painel/caixa");
  revalidatePath("/painel/salao");

  return {
    ok: true,
    data: {
      parcial: !tudoPago,
      tudoPago,
      mesaLiberada,
      valorRecebido,
      itensPagosCount: paidIds.length,
      itensRestantesCount,
      saldoRestante,
    },
  };
}
