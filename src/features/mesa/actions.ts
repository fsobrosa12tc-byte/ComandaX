"use server";

import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Json, ModoFechamentoConta } from "@/types/database.types";
import { sanitizeFirstName } from "./format";
import type { ActionResult, AdicionalSelecionado } from "./types";

interface SolicitarAberturaInput {
  restauranteId: string;
  mesaId: string;
}

export async function solicitarAberturaMesaAction(
  input: SolicitarAberturaInput
): Promise<ActionResult<{ chamadoId: string }>> {
  const supabase = await createServerSupabaseClient();

  const { data: mesa, error: mesaError } = await supabase
    .from("mesas")
    .select("id, restaurante_id, status")
    .eq("id", input.mesaId)
    .eq("restaurante_id", input.restauranteId)
    .maybeSingle();

  if (mesaError || !mesa) {
    return { ok: false, error: "Mesa não encontrada para este restaurante." };
  }

  if (mesa.status === "ocupada") {
    return { ok: false, error: "Esta mesa já foi liberada." };
  }

  const { data: existente } = await supabase
    .from("chamados_garcom")
    .select("id")
    .eq("restaurante_id", input.restauranteId)
    .eq("mesa_id", input.mesaId)
    .eq("tipo", "abertura_mesa")
    .eq("status", "pendente")
    .limit(1)
    .maybeSingle();

  if (existente) {
    return { ok: true, data: { chamadoId: existente.id } };
  }

  const { data: chamado, error: insertError } = await supabase
    .from("chamados_garcom")
    .insert({
      restaurante_id: input.restauranteId,
      mesa_id: input.mesaId,
      sessao_mesa_id: null,
      tipo: "abertura_mesa",
      status: "pendente",
    })
    .select("id")
    .single();

  if (insertError || !chamado) {
    return {
      ok: false,
      error: "Não foi possível solicitar abertura agora. Tente novamente.",
    };
  }

  if (mesa.status === "livre" && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminSupabaseClient();
    await admin
      .from("mesas")
      .update({ status: "aguardando_abertura" })
      .eq("id", input.mesaId)
      .eq("restaurante_id", input.restauranteId)
      .eq("status", "livre");
  }

  return { ok: true, data: { chamadoId: chamado.id } };
}

interface EnviarPedidoItemInput {
  produtoId: string;
  quantidade: number;
  adicionalItemIds: string[];
  observacaoItem?: string;
  origemIaUpsell?: boolean;
}

interface EnviarPedidoInput {
  restauranteId: string;
  mesaId: string;
  sessaoMesaId: string;
  clienteNomeOpcional?: string | null;
  observacoes?: string | null;
  origemIaUpsell?: boolean;
  itens: EnviarPedidoItemInput[];
}

export async function enviarPedidoMesaAction(
  input: EnviarPedidoInput
): Promise<ActionResult<{ pedidoId: string }>> {
  if (!input.itens.length) {
    return { ok: false, error: "Adicione ao menos um item ao pedido." };
  }

  const supabase = await createServerSupabaseClient();

  const { data: sessao, error: sessaoError } = await supabase
    .from("sessoes_mesa")
    .select("id, restaurante_id, mesa_id, status")
    .eq("id", input.sessaoMesaId)
    .eq("restaurante_id", input.restauranteId)
    .eq("mesa_id", input.mesaId)
    .eq("status", "ativa")
    .maybeSingle();

  if (sessaoError || !sessao) {
    return {
      ok: false,
      error: "Sessão da mesa inativa ou encerrada. Chame o garçom.",
    };
  }

  const produtoIds = [...new Set(input.itens.map((i) => i.produtoId))];
  const { data: produtosRows, error: prodError } = await supabase
    .from("produtos")
    .select("id, nome, preco, disponivel")
    .eq("restaurante_id", input.restauranteId)
    .in("id", produtoIds);

  if (prodError || !produtosRows?.length) {
    return { ok: false, error: "Erro ao validar itens do cardápio." };
  }

  const produtoMap = new Map(produtosRows.map((p) => [p.id, p]));

  const allAdicionalIds = [
    ...new Set(input.itens.flatMap((i) => i.adicionalItemIds)),
  ];

  const adicionalMap = new Map<
    string,
    { id: string; nome: string; preco_adicional: number; grupo_id: string }
  >();

  if (allAdicionalIds.length > 0) {
    const { data: adicionaisRows } = await supabase
      .from("itens_adicionais")
      .select("id, nome, preco_adicional, grupo_id, disponivel")
      .eq("restaurante_id", input.restauranteId)
      .in("id", allAdicionalIds)
      .eq("disponivel", true);

    for (const row of adicionaisRows ?? []) {
      adicionalMap.set(row.id, {
        id: row.id,
        nome: row.nome,
        preco_adicional: Number(row.preco_adicional),
        grupo_id: row.grupo_id,
      });
    }
  }

  const itensValidados: Array<{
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
    const produto = produtoMap.get(item.produtoId);
    if (!produto || !produto.disponivel) {
      return {
        ok: false,
        error: `O item "${produto?.nome ?? "selecionado"}" está indisponível no momento.`,
      };
    }

    const quantidade = Math.max(1, Math.min(50, Math.floor(item.quantidade)));
    const adicionaisSelecionados: AdicionalSelecionado[] = [];
    let somaAdicionais = 0;

    for (const addId of item.adicionalItemIds) {
      const add = adicionalMap.get(addId);
      if (add) {
        somaAdicionais += add.preco_adicional;
        adicionaisSelecionados.push({
          grupo_id: add.grupo_id,
          grupo_nome: "",
          item_id: add.id,
          nome: add.nome,
          preco_adicional: add.preco_adicional,
        });
      }
    }

    const precoBase = Number(produto.preco);
    const precoUnitario = precoBase + somaAdicionais;
    const subtotal = Number((precoUnitario * quantidade).toFixed(2));
    totalPedido += subtotal;

    itensValidados.push({
      produto_id: produto.id,
      nome_produto_snapshot: produto.nome,
      quantidade,
      preco_unitario: Number(precoBase.toFixed(2)),
      preco_adicionais: Number(somaAdicionais.toFixed(2)),
      adicionais_selecionados: adicionaisSelecionados as unknown as Json,
      observacao: item.observacaoItem?.trim().slice(0, 200) || null,
      origem_ia_upsell: Boolean(item.origemIaUpsell ?? input.origemIaUpsell),
      subtotal,
    });
  }

  const { data: pedido, error: pedidoError } = await supabase
    .from("pedidos")
    .insert({
      restaurante_id: input.restauranteId,
      sessao_mesa_id: input.sessaoMesaId,
      mesa_id: input.mesaId,
      cliente_nome_opcional: sanitizeFirstName(input.clienteNomeOpcional),
      status: "recebido",
      valor_total: Number(totalPedido.toFixed(2)),
      observacao_geral: input.observacoes?.trim().slice(0, 250) || null,
    })
    .select("id")
    .single();

  if (pedidoError || !pedido) {
    return {
      ok: false,
      error: "Não foi possível enviar seu pedido. Tente novamente.",
    };
  }

  const { error: itensError } = await supabase.from("pedido_itens").insert(
    itensValidados.map((item) => ({
      restaurante_id: input.restauranteId,
      pedido_id: pedido.id,
      ...item,
    }))
  );

  if (itensError) {
    return {
      ok: false,
      error: "Pedido criado, mas houve erro ao registrar os itens.",
    };
  }

  return { ok: true, data: { pedidoId: pedido.id } };
}

interface ChamadoSessaoInput {
  restauranteId: string;
  mesaId: string;
  sessaoMesaId: string;
}

export async function chamarGarcomAction(
  input: ChamadoSessaoInput
): Promise<ActionResult<{ chamadoId: string }>> {
  const supabase = await createServerSupabaseClient();

  const { data: sessao } = await supabase
    .from("sessoes_mesa")
    .select("id")
    .eq("id", input.sessaoMesaId)
    .eq("restaurante_id", input.restauranteId)
    .eq("mesa_id", input.mesaId)
    .eq("status", "ativa")
    .maybeSingle();

  if (!sessao) {
    return { ok: false, error: "Sessão da mesa não está ativa." };
  }

  const { data: chamado, error } = await supabase
    .from("chamados_garcom")
    .insert({
      restaurante_id: input.restauranteId,
      mesa_id: input.mesaId,
      sessao_mesa_id: input.sessaoMesaId,
      tipo: "atendimento",
      status: "pendente",
    })
    .select("id")
    .single();

  if (error || !chamado) {
    return { ok: false, error: "Não foi possível chamar o garçom agora." };
  }

  return { ok: true, data: { chamadoId: chamado.id } };
}

interface SolicitarFechamentoInput extends ChamadoSessaoInput {
  modoFechamento: ModoFechamentoConta;
  qtdPessoasDivisao?: number;
}

export async function solicitarFechamentoMesaAction(
  input: SolicitarFechamentoInput
): Promise<ActionResult<{ chamadoId: string }>> {
  const supabase = await createServerSupabaseClient();

  const { data: sessao } = await supabase
    .from("sessoes_mesa")
    .select("id")
    .eq("id", input.sessaoMesaId)
    .eq("restaurante_id", input.restauranteId)
    .eq("mesa_id", input.mesaId)
    .eq("status", "ativa")
    .maybeSingle();

  if (!sessao) {
    return { ok: false, error: "Sessão da mesa não está ativa." };
  }

  const { data: chamado, error } = await supabase
    .from("chamados_garcom")
    .insert({
      restaurante_id: input.restauranteId,
      mesa_id: input.mesaId,
      sessao_mesa_id: input.sessaoMesaId,
      tipo: "fechamento_conta",
      status: "pendente",
    })
    .select("id")
    .single();

  if (error || !chamado) {
    return {
      ok: false,
      error: "Não foi possível notificar o caixa agora. Tente novamente.",
    };
  }

  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminSupabaseClient();
    await Promise.all([
      admin
        .from("mesas")
        .update({ status: "fechamento_solicitado" })
        .eq("id", input.mesaId)
        .eq("restaurante_id", input.restauranteId)
        .eq("status", "ocupada"),
      admin
        .from("sessoes_mesa")
        .update({
          modo_fechamento: input.modoFechamento,
          qtd_pessoas_divisao: input.qtdPessoasDivisao ?? null,
        })
        .eq("id", input.sessaoMesaId)
        .eq("restaurante_id", input.restauranteId)
        .eq("status", "ativa"),
    ]);
  }

  return { ok: true, data: { chamadoId: chamado.id } };
}
