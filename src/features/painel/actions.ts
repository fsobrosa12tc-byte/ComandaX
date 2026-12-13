"use server";

import { revalidatePath } from "next/cache";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  Json,
  MeioPagamentoCaixa,
  ModoFechamentoConta,
  SetorImpressao,
} from "@/types/database.types";
import { getAuthenticatedStaffContext } from "./data";
import type { PainelActionResult } from "./types";

async function resolveEquipeUsuarioIdForRestaurante(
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

export async function liberarMesaAction(input: {
  mesaId: string;
  chamadoId?: string;
}): Promise<PainelActionResult<{ sessaoId: string }>> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) {
    return { ok: false, error: "Sessão de staff não autenticada." };
  }

  const admin = createAdminSupabaseClient();

  const { data: mesa, error: mesaError } = await admin
    .from("mesas")
    .select("id, restaurante_id, status, sessao_atual_id")
    .eq("id", input.mesaId)
    .maybeSingle();

  if (mesaError || !mesa) {
    console.error("[ABRIR SESSAO MESA ERROR]", mesaError ?? "Mesa não encontrada");
    return {
      ok: false,
      error: mesaError?.message || "Mesa não encontrada neste restaurante.",
    };
  }

  if (!staff.isMaster && mesa.restaurante_id !== staff.restauranteId) {
    return {
      ok: false,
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

  // 1. Verifica se já existe sessão ativa para esta mesa (evita duplicidade em cliques simultâneos)
  const { data: existingSessao, error: existingErr } = await admin
    .from("sessoes_mesa")
    .select("id")
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("mesa_id", mesa.id)
    .eq("status", "ativa")
    .maybeSingle();

  if (existingErr) {
    console.error("[ABRIR SESSAO MESA ERROR]", existingErr);
    return {
      ok: false,
      error: `Erro ao consultar sessão ativa: ${existingErr.message}`,
    };
  }

  let sessaoId = existingSessao?.id ?? null;

  // 2. Insere nova sessão caso não exista nenhuma ativa
  if (!sessaoId) {
    const { data: novaSessao, error: sessaoError } = await admin
      .from("sessoes_mesa")
      .insert({
        restaurante_id: mesa.restaurante_id,
        mesa_id: mesa.id,
        aberta_por_usuario_id: equipeUsuarioId,
        status: "ativa",
        subtotal: 0,
        desconto_gerencial: 0,
        acrescimo_gerencial: 0,
        valor_total: 0,
      })
      .select("id")
      .single();

    if (sessaoError || !novaSessao) {
      console.error("[ABRIR SESSAO MESA ERROR]", sessaoError);
      return {
        ok: false,
        error: sessaoError?.message
          ? `Erro ao abrir sessão da mesa: ${sessaoError.message}`
          : "Erro ao abrir sessão da mesa. Tente novamente.",
      };
    }

    sessaoId = novaSessao.id;
  }

  // 3. Atualiza a mesa para 'ocupada' com sessao_atual_id
  const { error: updateMesaError } = await admin
    .from("mesas")
    .update({
      status: "ocupada",
      sessao_atual_id: sessaoId,
    })
    .eq("id", mesa.id)
    .eq("restaurante_id", mesa.restaurante_id);

  if (updateMesaError) {
    console.error("[ABRIR SESSAO MESA ERROR]", updateMesaError);
    return {
      ok: false,
      error: `Erro ao atualizar status da mesa: ${updateMesaError.message}`,
    };
  }

  // 4. Marca todos os chamados de abertura pendentes da mesa como atendidos
  const nowIso = new Date().toISOString();
  let chamadoQuery = admin
    .from("chamados_garcom")
    .update({
      status: "atendido",
      atendido_por_usuario_id: equipeUsuarioId,
      atendido_em: nowIso,
      sessao_mesa_id: sessaoId,
    })
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("mesa_id", mesa.id)
    .eq("tipo", "abertura_mesa")
    .eq("status", "pendente");

  if (input.chamadoId) {
    chamadoQuery = chamadoQuery.eq("id", input.chamadoId);
  }

  const { error: chamadoErr } = await chamadoQuery;
  if (chamadoErr) {
    console.error("[ABRIR SESSAO MESA ERROR - CHAMADO]", chamadoErr);
  }

  revalidatePath("/painel/salao");
  revalidatePath("/painel/caixa");

  return { ok: true, data: { sessaoId } };
}

export async function atenderChamadoAction(input: {
  chamadoId: string;
}): Promise<PainelActionResult> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) {
    return { ok: false, error: "Sessão de staff não autenticada." };
  }

  const admin = createAdminSupabaseClient();
  const { data: chamado } = await admin
    .from("chamados_garcom")
    .select("id, restaurante_id")
    .eq("id", input.chamadoId)
    .maybeSingle();

  if (!chamado) {
    return { ok: false, error: "Chamado não encontrado." };
  }

  if (!staff.isMaster && chamado.restaurante_id !== staff.restauranteId) {
    return { ok: false, error: "Acesso negado ao chamado." };
  }

  const equipeUsuarioId =
    chamado.restaurante_id === staff.restauranteId
      ? staff.equipeUsuarioId
      : await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          chamado.restaurante_id
        );

  const { error } = await admin
    .from("chamados_garcom")
    .update({
      status: "atendido",
      atendido_por_usuario_id: equipeUsuarioId,
      atendido_em: new Date().toISOString(),
    })
    .eq("id", chamado.id)
    .eq("restaurante_id", chamado.restaurante_id);

  if (error) {
    console.error("[ATENDER CHAMADO ERROR]", error);
    return {
      ok: false,
      error: `Não foi possível marcar o chamado como atendido: ${error.message}`,
    };
  }

  revalidatePath("/painel/salao");
  return { ok: true };
}

export async function lancarPedidoAssistidoAction(input: {
  mesaId: string;
  sessaoMesaId: string;
  clienteNomeOpcional?: string;
  itens: Array<{
    produtoId: string;
    quantidade: number;
    observacaoItem?: string;
  }>;
}): Promise<PainelActionResult<{ pedidoId: string }>> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) {
    return { ok: false, error: "Sessão de staff não autenticada." };
  }

  if (!input.itens.length) {
    return { ok: false, error: "Selecione ao menos 1 item para lançar." };
  }

  const admin = createAdminSupabaseClient();

  const { data: mesa } = await admin
    .from("mesas")
    .select("id, restaurante_id, numero_identificador")
    .eq("id", input.mesaId)
    .maybeSingle();

  if (!mesa) {
    return { ok: false, error: "Mesa não encontrada." };
  }

  if (!staff.isMaster && mesa.restaurante_id !== staff.restauranteId) {
    return { ok: false, error: "Acesso negado à mesa." };
  }

  const { data: sessao } = await admin
    .from("sessoes_mesa")
    .select("id")
    .eq("id", input.sessaoMesaId)
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("mesa_id", mesa.id)
    .eq("status", "ativa")
    .maybeSingle();

  if (!sessao) {
    return { ok: false, error: "Mesa sem sessão ativa para lançamento." };
  }

  const equipeUsuarioId =
    mesa.restaurante_id === staff.restauranteId
      ? staff.equipeUsuarioId
      : await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          mesa.restaurante_id
        );

  const produtoIds = [...new Set(input.itens.map((i) => i.produtoId))];
  const { data: produtosRows } = await admin
    .from("produtos")
    .select("id, nome, preco, disponivel, setor_impressao")
    .eq("restaurante_id", mesa.restaurante_id)
    .in("id", produtoIds);

  const produtoMap = new Map((produtosRows ?? []).map((p) => [p.id, p]));

  const itensPorSetor = new Map<
    SetorImpressao,
    Array<{
      quantidade: number;
      nome: string;
      adicionais: string[];
      observacao: string | null;
    }>
  >();

  const itensToInsert: Array<{
    restaurante_id: string;
    produto_id: string;
    nome_produto_snapshot: string;
    quantidade: number;
    preco_unitario: number;
    preco_adicionais: number;
    adicionais_selecionados: Json;
    observacao: string | null;
    origem_ia_upsell: boolean;
    subtotal: number;
  }> = [];

  let totalPedido = 0;

  for (const item of input.itens) {
    const prod = produtoMap.get(item.produtoId);
    if (!prod || !prod.disponivel) {
      return { ok: false, error: "Um dos itens selecionados está indisponível." };
    }

    const quantidade = Math.max(1, Math.min(50, Math.floor(item.quantidade)));
    const precoUnitario = Number(prod.preco);
    const subtotal = Number((precoUnitario * quantidade).toFixed(2));
    totalPedido += subtotal;
    const observacao = item.observacaoItem?.trim().slice(0, 200) || null;

    itensToInsert.push({
      restaurante_id: mesa.restaurante_id,
      produto_id: prod.id,
      nome_produto_snapshot: prod.nome,
      quantidade,
      preco_unitario: precoUnitario,
      preco_adicionais: 0,
      adicionais_selecionados: [] as unknown as Json,
      observacao,
      origem_ia_upsell: false,
      subtotal,
    });

    const setorList = itensPorSetor.get(prod.setor_impressao) ?? [];
    setorList.push({
      quantidade,
      nome: prod.nome,
      adicionais: [],
      observacao,
    });
    itensPorSetor.set(prod.setor_impressao, setorList);
  }

  const clienteNome = input.clienteNomeOpcional?.trim().slice(0, 60) || null;

  const { data: pedido, error: pedidoError } = await admin
    .from("pedidos")
    .insert({
      restaurante_id: mesa.restaurante_id,
      sessao_mesa_id: input.sessaoMesaId,
      mesa_id: mesa.id,
      lancado_por_garcom_id: equipeUsuarioId,
      cliente_nome_opcional: clienteNome,
      status: "recebido",
      valor_total: Number(totalPedido.toFixed(2)),
    })
    .select("id, created_at")
    .single();

  if (pedidoError || !pedido) {
    console.error("[PEDIDO ASSISTIDO ERROR]", pedidoError);
    return {
      ok: false,
      error: pedidoError?.message || "Erro ao registrar pedido assistido.",
    };
  }

  const { error: itensError } = await admin
    .from("pedido_itens")
    .insert(itensToInsert.map((i) => ({ ...i, pedido_id: pedido.id })));

  if (itensError) {
    console.error("[PEDIDO ASSISTIDO ITENS ERROR]", itensError);
    return {
      ok: false,
      error: `Erro ao registrar itens do pedido: ${itensError.message}`,
    };
  }

  // Enfileira impressão ESC/POS separada por setor (cozinha / bar / copa)
  const jobs = [...itensPorSetor.entries()].map(([setor, itensSetor]) => ({
    restaurante_id: mesa.restaurante_id,
    pedido_id: pedido.id,
    setor_destino: setor,
    status: "pendente" as const,
    payload_escpos: {
      mesa: mesa.numero_identificador,
      horario: pedido.created_at,
      clienteNome,
      setor,
      itens: itensSetor,
    } as unknown as Json,
  }));

  if (jobs.length > 0) {
    await admin.from("fila_impressao").insert(jobs);
  }

  revalidatePath("/painel/salao");
  revalidatePath("/painel/caixa");
  return { ok: true, data: { pedidoId: pedido.id } };
}

export async function darBaixaCaixaAction(input: {
  mesaId: string;
  sessaoMesaId: string;
  meioPagamentoCaixa: MeioPagamentoCaixa;
  modoFechamento: ModoFechamentoConta;
  qtdPessoasDivisao?: number | null;
  valorBase: number;
  ajusteGerencial: number;
}): Promise<PainelActionResult<{ valorFinal: number }>> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) {
    return { ok: false, error: "Sessão de staff não autenticada." };
  }

  const admin = createAdminSupabaseClient();

  const { data: mesa } = await admin
    .from("mesas")
    .select("id, restaurante_id")
    .eq("id", input.mesaId)
    .maybeSingle();

  if (!mesa) {
    return { ok: false, error: "Mesa não encontrada." };
  }

  if (!staff.isMaster && mesa.restaurante_id !== staff.restauranteId) {
    return { ok: false, error: "Acesso negado à mesa." };
  }

  const equipeUsuarioId =
    mesa.restaurante_id === staff.restauranteId
      ? staff.equipeUsuarioId
      : await resolveEquipeUsuarioIdForRestaurante(
          staff.userId,
          mesa.restaurante_id
        );

  const valorFinal = Math.max(
    0,
    Number((input.valorBase + input.ajusteGerencial).toFixed(2))
  );
  const nowIso = new Date().toISOString();

  const { error: sessaoError } = await admin
    .from("sessoes_mesa")
    .update({
      status: "encerrada",
      encerrada_em: nowIso,
      encerrada_por_usuario_id: equipeUsuarioId,
      modo_fechamento: input.modoFechamento,
      qtd_pessoas_divisao: input.qtdPessoasDivisao ?? null,
      meio_pagamento_caixa: input.meioPagamentoCaixa,
      subtotal: Number(input.valorBase.toFixed(2)),
      desconto_gerencial:
        input.ajusteGerencial < 0
          ? Number(Math.abs(input.ajusteGerencial).toFixed(2))
          : 0,
      acrescimo_gerencial:
        input.ajusteGerencial > 0
          ? Number(input.ajusteGerencial.toFixed(2))
          : 0,
      valor_total: valorFinal,
    })
    .eq("id", input.sessaoMesaId)
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("mesa_id", mesa.id)
    .eq("status", "ativa");

  if (sessaoError) {
    console.error("[BAIXA CAIXA ERROR]", sessaoError);
    return {
      ok: false,
      error: `Erro ao encerrar sessão da mesa no caixa: ${sessaoError.message}`,
    };
  }

  // Libera mesa imediatamente e invalida sessão anterior no celular do cliente
  const { error: mesaError } = await admin
    .from("mesas")
    .update({
      status: "livre",
      sessao_atual_id: null,
    })
    .eq("id", mesa.id)
    .eq("restaurante_id", mesa.restaurante_id);

  if (mesaError) {
    console.error("[BAIXA CAIXA MESA ERROR]", mesaError);
    return {
      ok: false,
      error: `Sessão encerrada, mas houve falha ao liberar a mesa: ${mesaError.message}`,
    };
  }

  // Marca chamados pendentes da mesa como atendidos
  await admin
    .from("chamados_garcom")
    .update({
      status: "atendido",
      atendido_por_usuario_id: equipeUsuarioId,
      atendido_em: nowIso,
    })
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("mesa_id", mesa.id)
    .eq("status", "pendente");

  revalidatePath("/painel/caixa");
  revalidatePath("/painel/salao");

  return { ok: true, data: { valorFinal } };
}
