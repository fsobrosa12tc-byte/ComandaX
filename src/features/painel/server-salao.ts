import "server-only";

import { revalidatePath } from "next/cache";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getAuthenticatedStaffContext } from "./data";
import { resolveEquipeUsuarioIdForRestaurante } from "./server-fechar-mesa";

const SALAO_ALLOWED_ROLES = new Set(["garcom", "gerente", "owner"]);

function hasSalaoManagementRole(isMaster: boolean, role: string): boolean {
  return isMaster || SALAO_ALLOWED_ROLES.has(role);
}

export async function autorizarTrocaMesaCore(input: {
  chamadoId?: string;
  mesaOrigemId?: string;
  mesaDestinoId?: string;
  acao?: "autorizar" | "recusar";
}): Promise<
  | {
      ok: true;
      data: {
        recusada: boolean;
        mesaOrigemId: string;
        mesaDestinoId: string;
        novaMesaNumero?: string;
        sessaoMesaId?: string;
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

  if (!hasSalaoManagementRole(staff.isMaster, staff.role)) {
    return {
      ok: false,
      statusCode: 403,
      error: "Somente Garçom, Gerente ou Proprietário podem autorizar troca de mesa.",
    };
  }

  const admin = createAdminSupabaseClient();
  const acao = input.acao ?? "autorizar";

  let chamadoRow: {
    id: string;
    restaurante_id: string;
    mesa_id: string;
    mesa_destino_id: string | null;
    sessao_mesa_id: string | null;
    tipo: string;
    status: string;
  } | null = null;

  if (input.chamadoId) {
    const { data } = await admin
      .from("chamados_garcom")
      .select(
        "id, restaurante_id, mesa_id, mesa_destino_id, sessao_mesa_id, tipo, status"
      )
      .eq("id", input.chamadoId)
      .maybeSingle();
    chamadoRow = data;
  }

  const mesaOrigemId = input.mesaOrigemId ?? chamadoRow?.mesa_id ?? null;
  const mesaDestinoId =
    input.mesaDestinoId ?? chamadoRow?.mesa_destino_id ?? null;

  if (!mesaOrigemId || !mesaDestinoId) {
    return {
      ok: false,
      statusCode: 400,
      error: "Dados da troca de mesa incompletos.",
    };
  }

  const { data: mesaOrigem } = await admin
    .from("mesas")
    .select("id, restaurante_id, numero_identificador, status, sessao_atual_id")
    .eq("id", mesaOrigemId)
    .maybeSingle();

  if (!mesaOrigem) {
    return {
      ok: false,
      statusCode: 404,
      error: "Mesa de origem não encontrada.",
    };
  }

  if (!staff.isMaster && mesaOrigem.restaurante_id !== staff.restauranteId) {
    return {
      ok: false,
      statusCode: 403,
      error: "Acesso negado à mesa de outro restaurante.",
    };
  }

  const equipeUsuarioId =
    mesaOrigem.restaurante_id === staff.restauranteId
      ? (staff.equipeUsuarioId ??
        (await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          mesaOrigem.restaurante_id
        )))
      : await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          mesaOrigem.restaurante_id
        );

  const nowIso = new Date().toISOString();

  if (acao === "recusar") {
    if (chamadoRow) {
      await admin
        .from("chamados_garcom")
        .update({
          status: "atendido",
          atendido_por_usuario_id: equipeUsuarioId,
          atendido_em: nowIso,
        })
        .eq("id", chamadoRow.id)
        .eq("restaurante_id", mesaOrigem.restaurante_id);
    } else {
      await admin
        .from("chamados_garcom")
        .update({
          status: "atendido",
          atendido_por_usuario_id: equipeUsuarioId,
          atendido_em: nowIso,
        })
        .eq("restaurante_id", mesaOrigem.restaurante_id)
        .eq("mesa_id", mesaOrigem.id)
        .eq("tipo", "troca_mesa")
        .eq("status", "pendente");
    }

    revalidatePath("/painel/salao");
    return {
      ok: true,
      data: {
        recusada: true,
        mesaOrigemId,
        mesaDestinoId,
      },
    };
  }

  // Autorização da troca: validar mesa de destino ainda livre e sessão ativa na origem
  const { data: mesaDestino } = await admin
    .from("mesas")
    .select("id, restaurante_id, numero_identificador, status, ativa")
    .eq("id", mesaDestinoId)
    .eq("restaurante_id", mesaOrigem.restaurante_id)
    .eq("ativa", true)
    .maybeSingle();

  if (!mesaDestino || mesaDestino.status !== "livre") {
    return {
      ok: false,
      statusCode: 409,
      error: "A mesa de destino não está mais livre para transferência.",
    };
  }

  const sessaoIdHint =
    chamadoRow?.sessao_mesa_id ?? mesaOrigem.sessao_atual_id ?? null;

  const { data: sessaoAtiva } = await admin
    .from("sessoes_mesa")
    .select("id, mesa_id")
    .eq("restaurante_id", mesaOrigem.restaurante_id)
    .eq("status", "ativa")
    .eq(sessaoIdHint ? "id" : "mesa_id", sessaoIdHint ?? mesaOrigem.id)
    .maybeSingle();

  if (!sessaoAtiva) {
    return {
      ok: false,
      statusCode: 409,
      error: "Não há sessão ativa nesta mesa para transferir.",
    };
  }

  // 1. Transfere sessão ativa e pedidos/pagamentos para a nova mesa
  const { error: sessaoMoveErr } = await admin
    .from("sessoes_mesa")
    .update({ mesa_id: mesaDestino.id })
    .eq("id", sessaoAtiva.id)
    .eq("restaurante_id", mesaOrigem.restaurante_id)
    .eq("status", "ativa");

  if (sessaoMoveErr) {
    console.error("[AUTORIZAR TROCA SESSAO ERROR]", sessaoMoveErr);
    return {
      ok: false,
      statusCode: 500,
      error: `Erro ao transferir sessão para a nova mesa: ${sessaoMoveErr.message}`,
    };
  }

  const [pedidosMoveRes] = await Promise.all([
    admin
      .from("pedidos")
      .update({ mesa_id: mesaDestino.id })
      .eq("restaurante_id", mesaOrigem.restaurante_id)
      .eq("sessao_mesa_id", sessaoAtiva.id),
    admin
      .from("pagamentos_sessao")
      .update({ mesa_id: mesaDestino.id })
      .eq("restaurante_id", mesaOrigem.restaurante_id)
      .eq("sessao_mesa_id", sessaoAtiva.id),
  ]);

  if (pedidosMoveRes.error) {
    console.error("[AUTORIZAR TROCA PEDIDOS ERROR]", pedidosMoveRes.error);
  }

  const statusNovaMesa =
    mesaOrigem.status === "fechamento_solicitado"
      ? "fechamento_solicitado"
      : "ocupada";

  // 2. Libera mesa antiga e ocupa mesa nova com a mesma sessão
  await Promise.all([
    admin
      .from("mesas")
      .update({
        status: "livre",
        sessao_atual_id: null,
      })
      .eq("id", mesaOrigem.id)
      .eq("restaurante_id", mesaOrigem.restaurante_id),
    admin
      .from("mesas")
      .update({
        status: statusNovaMesa,
        sessao_atual_id: sessaoAtiva.id,
      })
      .eq("id", mesaDestino.id)
      .eq("restaurante_id", mesaOrigem.restaurante_id),
  ]);

  // 3. Marca o chamado de troca como atendido e move eventuais outros chamados pendentes da sessão
  await Promise.all([
    admin
      .from("chamados_garcom")
      .update({
        status: "atendido",
        atendido_por_usuario_id: equipeUsuarioId,
        atendido_em: nowIso,
      })
      .eq("restaurante_id", mesaOrigem.restaurante_id)
      .eq("mesa_id", mesaOrigem.id)
      .eq("tipo", "troca_mesa")
      .eq("status", "pendente"),
    admin
      .from("chamados_garcom")
      .update({ mesa_id: mesaDestino.id })
      .eq("restaurante_id", mesaOrigem.restaurante_id)
      .eq("sessao_mesa_id", sessaoAtiva.id)
      .eq("status", "pendente")
      .neq("tipo", "troca_mesa"),
  ]);

  revalidatePath("/painel/salao");
  revalidatePath("/painel/caixa");
  revalidatePath("/painel/cozinha");

  return {
    ok: true,
    data: {
      recusada: false,
      mesaOrigemId: mesaOrigem.id,
      mesaDestinoId: mesaDestino.id,
      novaMesaNumero: mesaDestino.numero_identificador,
      sessaoMesaId: sessaoAtiva.id,
    },
  };
}

export async function cancelarMesaVaziaCore(input: {
  mesaId: string;
  sessaoMesaId?: string | null;
  motivo?: string | null;
}): Promise<
  | {
      ok: true;
      data: { mesaId: string; mesaLiberada: true };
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

  // Regra estrita RBAC: somente Garçom, Gerente, Owner ou Conta Mestre
  if (!hasSalaoManagementRole(staff.isMaster, staff.role)) {
    return {
      ok: false,
      statusCode: 403,
      error:
        "Somente Garçom, Gerente ou Proprietário podem cancelar abertura de mesa sem consumo.",
    };
  }

  const admin = createAdminSupabaseClient();

  const { data: mesa } = await admin
    .from("mesas")
    .select("id, restaurante_id, numero_identificador, status, sessao_atual_id")
    .eq("id", input.mesaId)
    .maybeSingle();

  if (!mesa) {
    return { ok: false, statusCode: 404, error: "Mesa não encontrada." };
  }

  if (!staff.isMaster && mesa.restaurante_id !== staff.restauranteId) {
    return {
      ok: false,
      statusCode: 403,
      error: "Acesso negado à mesa de outro restaurante.",
    };
  }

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

  if (sessaoIds.length > 0) {
    const { data: pedidosValidos, error: pedidosErr } = await admin
      .from("pedidos")
      .select("id, valor_total")
      .eq("restaurante_id", mesa.restaurante_id)
      .in("sessao_mesa_id", sessaoIds)
      .neq("status", "cancelado");

    if (pedidosErr) {
      return {
        ok: false,
        statusCode: 500,
        error: "Erro ao verificar consumo da mesa.",
      };
    }

    const totalSessoes = (sessoesAtivas ?? []).reduce(
      (acc, s) => acc + Number(s.valor_total ?? 0),
      0
    );

    if ((pedidosValidos?.length ?? 0) > 0 || totalSessoes > 0) {
      return {
        ok: false,
        statusCode: 400,
        error:
          "Esta mesa já possui consumo registrado e deve ser encerrada pelo Caixa.",
      };
    }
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

  const nowIso = new Date().toISOString();

  if (sessaoIds.length > 0) {
    const { error: encerrarErr } = await admin
      .from("sessoes_mesa")
      .update({
        status: "encerrada",
        encerrada_em: nowIso,
        encerrada_por_usuario_id: equipeUsuarioId,
        observacao_caixa: "Cancelada pelo salão sem consumo",
        subtotal: 0,
        valor_total: 0,
      })
      .eq("restaurante_id", mesa.restaurante_id)
      .in("id", sessaoIds)
      .eq("status", "ativa");

    if (encerrarErr) {
      console.error("[CANCELAR MESA VAZIA SESSAO ERROR]", encerrarErr);
      return {
        ok: false,
        statusCode: 500,
        error: `Erro ao encerrar sessão vazia: ${encerrarErr.message}`,
      };
    }
  }

  const { error: mesaUpdateErr } = await admin
    .from("mesas")
    .update({
      status: "livre",
      sessao_atual_id: null,
    })
    .eq("id", mesa.id)
    .eq("restaurante_id", mesa.restaurante_id);

  if (mesaUpdateErr) {
    console.error("[CANCELAR MESA VAZIA UPDATE ERROR]", mesaUpdateErr);
    return {
      ok: false,
      statusCode: 500,
      error: `Erro ao liberar mesa: ${mesaUpdateErr.message}`,
    };
  }

  await Promise.all([
    admin
      .from("chamados_garcom")
      .update({
        status: "atendido",
        atendido_por_usuario_id: equipeUsuarioId,
        atendido_em: nowIso,
      })
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("mesa_id", mesa.id)
      .eq("status", "pendente"),
    admin.from("auditoria_cancelamentos").insert({
      restaurante_id: mesa.restaurante_id,
      pedido_id: null,
      sessao_mesa_id: sessaoIds[0] ?? null,
      usuario_id: equipeUsuarioId,
      motivo:
        input.motivo?.trim().slice(0, 200) ||
        "Abertura de mesa cancelada sem consumo",
      valor_cancelado: 0,
    }),
  ]);

  revalidatePath("/painel/salao");
  revalidatePath("/painel/caixa");
  revalidatePath("/painel/dashboard");

  return {
    ok: true,
    data: {
      mesaId: mesa.id,
      mesaLiberada: true,
    },
  };
}
