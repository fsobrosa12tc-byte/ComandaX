"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  PlanoComandax,
  RoleEquipe,
  SetorImpressao,
} from "@/types/database.types";
import { getAdminStaffContext } from "./data";
import {
  PLANOS_SAAS_CATALOGO,
  type AdminActionResult,
  type CategoriaAdmin,
  type MesaAdmin,
  type ProdutoAdmin,
} from "./types";

// ============================================================================
// CARDÁPIO & PAUSA RÁPIDA (REQ-09)
// ============================================================================

export async function criarCategoriaAction(input: {
  nome: string;
  descricao?: string;
}): Promise<AdminActionResult<CategoriaAdmin>> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const nome = input.nome.trim();
  if (!nome) return { ok: false, error: "Informe o nome da categoria." };

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("categorias")
    .insert({
      restaurante_id: staff.restauranteId,
      nome,
      descricao: input.descricao?.trim() || null,
      ativa: true,
    })
    .select("id, nome, descricao, ordem, ativa")
    .single();

  if (error || !data) {
    return { ok: false, error: "Erro ao criar categoria." };
  }

  revalidatePath("/painel/admin/cardapio");
  return { ok: true, data };
}

export async function salvarProdutoAction(input: {
  id?: string;
  categoriaId: string;
  nome: string;
  descricao?: string;
  preco: number;
  imagemUrl?: string | null;
  destinoImpressao: SetorImpressao;
  tagsCombinacao: string[];
}): Promise<AdminActionResult<ProdutoAdmin>> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const nome = input.nome.trim();
  if (!nome || !input.categoriaId) {
    return { ok: false, error: "Preencha nome e categoria do produto." };
  }

  const supabase = await createServerSupabaseClient();
  const payload = {
    restaurante_id: staff.restauranteId,
    categoria_id: input.categoriaId,
    nome,
    descricao: input.descricao?.trim() || null,
    preco: Math.max(0, Number(input.preco.toFixed(2))),
    imagem_url: input.imagemUrl?.trim() || null,
    destino_impressao: input.destinoImpressao,
    tags_combinacao: input.tagsCombinacao
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  };

  const query = input.id
    ? supabase
        .from("produtos")
        .update(payload)
        .eq("id", input.id)
        .eq("restaurante_id", staff.restauranteId)
    : supabase.from("produtos").insert({ ...payload, disponivel: true });

  const { data, error } = await query
    .select(
      "id, categoria_id, nome, descricao, preco, imagem_url, disponivel, destino_impressao, tags_combinacao, ordem"
    )
    .single();

  if (error || !data) {
    return { ok: false, error: "Não foi possível salvar o produto." };
  }

  revalidatePath("/painel/admin/cardapio");
  return { ok: true, data: { ...data, preco: Number(data.preco) } };
}

export async function toggleDisponibilidadeProdutoAction(input: {
  produtoId: string;
  disponivel: boolean;
}): Promise<AdminActionResult> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("produtos")
    .update({ disponivel: input.disponivel })
    .eq("id", input.produtoId)
    .eq("restaurante_id", staff.restauranteId);

  if (error) {
    return { ok: false, error: "Falha ao atualizar disponibilidade do item." };
  }

  revalidatePath("/painel/admin/cardapio");
  return { ok: true };
}

export async function excluirProdutoAction(input: {
  produtoId: string;
}): Promise<AdminActionResult> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("produtos")
    .delete()
    .eq("id", input.produtoId)
    .eq("restaurante_id", staff.restauranteId);

  if (error) {
    return {
      ok: false,
      error: "Não foi possível excluir (item pode já possuir pedidos vinculados).",
    };
  }

  revalidatePath("/painel/admin/cardapio");
  return { ok: true };
}

export async function criarGrupoAdicionalAction(input: {
  produtoId: string;
  nome: string;
  minEscolhas: number;
  maxEscolhas: number;
}): Promise<AdminActionResult<{ id: string }>> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("grupos_adicionais")
    .insert({
      restaurante_id: staff.restauranteId,
      produto_id: input.produtoId,
      nome: input.nome.trim(),
      min_escolhas: Math.max(0, input.minEscolhas),
      max_escolhas: Math.max(1, input.maxEscolhas),
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: "Erro ao criar grupo de adicionais." };
  }

  revalidatePath("/painel/admin/cardapio");
  return { ok: true, data };
}

export async function criarItemAdicionalAction(input: {
  grupoAdicionalId: string;
  nome: string;
  precoAcrescimo: number;
}): Promise<AdminActionResult<{ id: string }>> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("itens_adicionais")
    .insert({
      restaurante_id: staff.restauranteId,
      grupo_adicional_id: input.grupoAdicionalId,
      nome: input.nome.trim(),
      preco_acrescimo: Math.max(0, Number(input.precoAcrescimo.toFixed(2))),
      disponivel: true,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: "Erro ao criar opção adicional." };
  }

  revalidatePath("/painel/admin/cardapio");
  return { ok: true, data };
}

// ============================================================================
// MESAS & TRAVA DE LIMITE DO PLANO
// ============================================================================

export async function criarMesaAction(input: {
  numeroIdentificador: string;
}): Promise<AdminActionResult<MesaAdmin>> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const numero = input.numeroIdentificador.trim();
  if (!numero) return { ok: false, error: "Informe o identificador da mesa." };

  const supabase = await createServerSupabaseClient();

  const { count } = await supabase
    .from("mesas")
    .select("id", { count: "exact", head: true })
    .eq("restaurante_id", staff.restauranteId);

  if ((count ?? 0) >= staff.limiteMesas) {
    return {
      ok: false,
      error: `Limite de ${staff.limiteMesas} mesas do plano ${staff.plano.toUpperCase()} atingido. Faça upgrade para adicionar mais mesas.`,
    };
  }

  const { data, error } = await supabase
    .from("mesas")
    .insert({
      restaurante_id: staff.restauranteId,
      numero_identificador: numero,
      status: "livre",
    })
    .select("id, numero_identificador, qr_code_token, status, created_at")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: "Erro ao cadastrar mesa (verifique se o identificador já existe).",
    };
  }

  revalidatePath("/painel/admin/mesas");
  return { ok: true, data };
}

export async function excluirMesaAction(input: {
  mesaId: string;
}): Promise<AdminActionResult> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("mesas")
    .delete()
    .eq("id", input.mesaId)
    .eq("restaurante_id", staff.restauranteId);

  if (error) {
    return { ok: false, error: "Não foi possível remover a mesa." };
  }

  revalidatePath("/painel/admin/mesas");
  return { ok: true };
}

// ============================================================================
// EQUIPE (RBAC) & PLANOS SAAS (REQ-11)
// ============================================================================

export async function vincularMembroEquipeAction(input: {
  userId: string;
  role: RoleEquipe;
}): Promise<AdminActionResult> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  if (input.role === "owner" && staff.role !== "owner") {
    return { ok: false, error: "Apenas o Owner pode atribuir papel de Owner." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("equipe_usuarios").insert({
    restaurante_id: staff.restauranteId,
    user_id: input.userId.trim(),
    role: input.role,
    ativo: true,
  });

  if (error) {
    return {
      ok: false,
      error: "Não foi possível vincular o usuário (verifique o UUID do Auth).",
    };
  }

  revalidatePath("/painel/admin/equipe");
  return { ok: true };
}

export async function atualizarRoleMembroAction(input: {
  membroId: string;
  role: RoleEquipe;
}): Promise<AdminActionResult> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  if (input.role === "owner" && staff.role !== "owner") {
    return { ok: false, error: "Apenas o Owner pode promover para Owner." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("equipe_usuarios")
    .update({ role: input.role })
    .eq("id", input.membroId)
    .eq("restaurante_id", staff.restauranteId);

  if (error) {
    return { ok: false, error: "Erro ao atualizar permissão do colaborador." };
  }

  revalidatePath("/painel/admin/equipe");
  return { ok: true };
}

export async function toggleAtivoMembroAction(input: {
  membroId: string;
  ativo: boolean;
}): Promise<AdminActionResult> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return { ok: false, error: "Sem permissão administrativa." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("equipe_usuarios")
    .update({ ativo: input.ativo })
    .eq("id", input.membroId)
    .eq("restaurante_id", staff.restauranteId);

  if (error) {
    return { ok: false, error: "Erro ao alterar status do colaborador." };
  }

  revalidatePath("/painel/admin/equipe");
  return { ok: true };
}

export async function atualizarPlanoSaasAction(input: {
  plano: PlanoComandax;
  ciclo: "mensal" | "anual";
}): Promise<AdminActionResult> {
  const staff = await getAdminStaffContext(["owner"]);
  if (!staff) {
    return {
      ok: false,
      error: "Apenas o proprietário (Owner) pode alterar o plano SaaS.",
    };
  }

  const planoConfig = PLANOS_SAAS_CATALOGO.find((p) => p.id === input.plano);
  if (!planoConfig) {
    return { ok: false, error: "Plano inválido." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("restaurantes")
    .update({
      plano: planoConfig.id,
      limite_mesas: planoConfig.limiteMesas,
      ia_upsell_ativa: planoConfig.iaUpsellAtiva,
      multi_impressora_ativa: planoConfig.multiImpressoraAtiva,
    })
    .eq("id", staff.restauranteId);

  if (error) {
    return { ok: false, error: "Não foi possível atualizar o plano agora." };
  }

  revalidatePath("/painel/admin/equipe");
  revalidatePath("/painel/admin/mesas");
  revalidatePath("/painel/dashboard");
  return { ok: true };
}
