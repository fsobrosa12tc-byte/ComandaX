"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  Json,
  MeioPagamentoCaixa,
  ModoFechamentoConta,
  SetorImpressao,
} from "@/types/database.types";
import { getAuthenticatedStaffContext } from "./data";
import type { PainelActionResult } from "./types";

export async function liberarMesaAction(input: {
  mesaId: string;
  chamadoId?: string;
}): Promise<PainelActionResult<{ sessaoId: string }>> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) {
    return { ok: false, error: "Sessão de staff não autenticada." };
  }

  const supabase = await createServerSupabaseClient();

  const { data: mesa, error: mesaError } = await supabase
    .from("mesas")
    .select("id, status, sessao_atual_id")
    .eq("id", input.mesaId)
    .eq("restaurante_id", staff.restauranteId)
    .maybeSingle();

  if (mesaError || !mesa) {
    return { ok: false, error: "Mesa não encontrada neste restaurante." };
  }

  let sessaoId = mesa.sessao_atual_id;

  if (!sessaoId || mesa.status !== "ocupada") {
    const { data: existingSessao } = await supabase
      .from("sessoes_mesa")
      .select("id")
      .eq("restaurante_id", staff.restauranteId)
      .eq("mesa_id", mesa.id)
      .eq("status", "ativa")
      .maybeSingle();

    if (existingSessao) {
      sessaoId = existingSessao.id;
    } else {
      const { data: novaSessao, error: sessaoError } = await supabase
        .from("sessoes_mesa")
        .insert({
          restaurante_id: staff.restauranteId,
          mesa_id: mesa.id,
          aberta_por_usuario_id: staff.userId,
          status: "ativa",
          valor_total: 0,
        })
        .select("id")
        .single();

      if (sessaoError || !novaSessao) {
        return {
          ok: false,
          error: "Erro ao abrir sessão da mesa. Tente novamente.",
        };
      }
      sessaoId = novaSessao.id;
    }

    const { error: updateMesaError } = await supabase
      .from("mesas")
      .update({
        status: "ocupada",
        sessao_atual_id: sessaoId,
      })
      .eq("id", mesa.id)
      .eq("restaurante_id", staff.restauranteId);

    if (updateMesaError) {
      return { ok: false, error: "Erro ao atualizar status da mesa." };
    }
  }

  const nowIso = new Date().toISOString();
  const chamadoQuery = supabase
    .from("chamados_garcom")
    .update({
      status: "atendido",
      atendido_por_usuario_id: staff.userId,
      atendido_em: nowIso,
      sessao_mesa_id: sessaoId,
    })
    .eq("restaurante_id", staff.restauranteId)
    .eq("mesa_id", mesa.id)
    .eq("tipo", "abertura_mesa")
    .eq("status", "pendente");

  if (input.chamadoId) {
    await chamadoQuery.eq("id", input.chamadoId);
  } else {
    await chamadoQuery;
  }

  return { ok: true, data: { sessaoId } };
}

export async function atenderChamadoAction(input: {
  chamadoId: string;
}): Promise<PainelActionResult> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) {
    return { ok: false, error: "Sessão de staff não autenticada." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("chamados_garcom")
    .update({
      status: "atendido",
      atendido_por_usuario_id: staff.userId,
      atendido_em: new Date().toISOString(),
    })
    .eq("id", input.chamadoId)
    .eq("restaurante_id", staff.restauranteId);

  if (error) {
    return { ok: false, error: "Não foi possível marcar o chamado como atendido." };
  }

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

  const supabase = await createServerSupabaseClient();

  const { data: mesa } = await supabase
    .from("mesas")
    .select("id, numero_identificador")
    .eq("id", input.mesaId)
    .eq("restaurante_id", staff.restauranteId)
    .maybeSingle();

  const { data: sessao } = await supabase
    .from("sessoes_mesa")
    .select("id")
    .eq("id", input.sessaoMesaId)
    .eq("restaurante_id", staff.restauranteId)
    .eq("mesa_id", input.mesaId)
    .eq("status", "ativa")
    .maybeSingle();

  if (!mesa || !sessao) {
    return { ok: false, error: "Mesa sem sessão ativa para lançamento." };
  }

  const produtoIds = [...new Set(input.itens.map((i) => i.produtoId))];
  const { data: produtosRows } = await supabase
    .from("produtos")
    .select("id, nome, preco, disponivel, setor_impressao")
    .eq("restaurante_id", staff.restauranteId)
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
      restaurante_id: staff.restauranteId,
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

  const { data: pedido, error: pedidoError } = await supabase
    .from("pedidos")
    .insert({
      restaurante_id: staff.restauranteId,
      sessao_mesa_id: input.sessaoMesaId,
      mesa_id: input.mesaId,
      lancado_por_garcom_id: staff.userId,
      cliente_nome_opcional: clienteNome,
      status: "recebido",
      valor_total: Number(totalPedido.toFixed(2)),
    })
    .select("id, created_at")
    .single();

  if (pedidoError || !pedido) {
    return { ok: false, error: "Erro ao registrar pedido assistido." };
  }

  const { error: itensError } = await supabase
    .from("pedido_itens")
    .insert(itensToInsert.map((i) => ({ ...i, pedido_id: pedido.id })));

  if (itensError) {
    return { ok: false, error: "Erro ao registrar itens do pedido." };
  }

  // Enfileira impressão ESC/POS separada por setor (cozinha / bar / copa)
  const jobs = [...itensPorSetor.entries()].map(([setor, itensSetor]) => ({
    restaurante_id: staff.restauranteId,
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
    await supabase.from("fila_impressao").insert(jobs);
  }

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

  const valorFinal = Math.max(
    0,
    Number((input.valorBase + input.ajusteGerencial).toFixed(2))
  );
  const nowIso = new Date().toISOString();

  const supabase = await createServerSupabaseClient();

  const { error: sessaoError } = await supabase
    .from("sessoes_mesa")
    .update({
      status: "encerrada",
      encerrada_em: nowIso,
      encerrada_por_usuario_id: staff.userId,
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
    .eq("restaurante_id", staff.restauranteId)
    .eq("mesa_id", input.mesaId)
    .eq("status", "ativa");

  if (sessaoError) {
    return {
      ok: false,
      error: "Erro ao encerrar sessão da mesa no caixa.",
    };
  }

  // Libera mesa imediatamente e invalida sessão anterior no celular do cliente
  const { error: mesaError } = await supabase
    .from("mesas")
    .update({
      status: "livre",
      sessao_atual_id: null,
    })
    .eq("id", input.mesaId)
    .eq("restaurante_id", staff.restauranteId);

  if (mesaError) {
    return {
      ok: false,
      error: "Sessão encerrada, mas houve falha ao liberar a mesa.",
    };
  }

  // Marca chamados pendentes da mesa como atendidos
  await supabase
    .from("chamados_garcom")
    .update({
      status: "atendido",
      atendido_por_usuario_id: staff.userId,
      atendido_em: nowIso,
    })
    .eq("restaurante_id", staff.restauranteId)
    .eq("mesa_id", input.mesaId)
    .eq("status", "pendente");

  return { ok: true, data: { valorFinal } };
}
