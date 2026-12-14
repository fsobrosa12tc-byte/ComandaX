import { isMasterAccount } from "@/lib/auth/master";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  CaixaBootstrapData,
  PedidoResumoCaixa,
  SalaoBootstrapData,
  StaffContext,
} from "./types";

export async function getAuthenticatedStaffContext(): Promise<StaffContext | null> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return null;
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: vinculo } = await supabase
    .from("equipe_usuarios")
    .select("id, restaurante_id, role")
    .eq("user_id", user.id)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();

  const master = isMasterAccount(user.email);
  if (!master && !vinculo) return null;

  let restauranteId = vinculo?.restaurante_id ?? null;
  if (!restauranteId && master) {
    const { data: firstRest } = await supabase
      .from("restaurantes")
      .select("id")
      .eq("ativo", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    restauranteId = firstRest?.id ?? null;
  }

  if (!restauranteId) return null;

  const { data: restaurante } = await supabase
    .from("restaurantes")
    .select("id, nome, slug, ativo")
    .eq("id", restauranteId)
    .eq("ativo", true)
    .maybeSingle();

  if (!restaurante) return null;

  return {
    userId: user.id,
    equipeUsuarioId: vinculo?.id ?? null,
    email: user.email ?? null,
    isMaster: master,
    restauranteId: restaurante.id,
    restauranteNome: restaurante.nome,
    restauranteSlug: restaurante.slug,
    role: master ? "owner" : (vinculo?.role ?? "owner"),
  };
}

export async function loadSalaoBootstrap(): Promise<SalaoBootstrapData | null> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) return null;

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : await createServerSupabaseClient();

  const [mesasRes, sessoesRes, chamadosRes, produtosRes] = await Promise.all([
    supabase
      .from("mesas")
      .select(
        "id, restaurante_id, numero_identificador, qr_code_token, status, sessao_atual_id, updated_at"
      )
      .eq("restaurante_id", staff.restauranteId)
      .order("numero_identificador", { ascending: true }),
    supabase
      .from("sessoes_mesa")
      .select(
        "id, restaurante_id, mesa_id, aberta_em, status, modo_fechamento, qtd_pessoas_divisao, meio_pagamento_caixa, valor_total"
      )
      .eq("restaurante_id", staff.restauranteId)
      .eq("status", "ativa"),
    supabase
      .from("chamados_garcom")
      .select(
        "id, restaurante_id, mesa_id, sessao_mesa_id, tipo, status, created_at"
      )
      .eq("restaurante_id", staff.restauranteId)
      .eq("status", "pendente")
      .order("created_at", { ascending: true }),
    supabase
      .from("produtos")
      .select("id, nome, preco, disponivel, setor_impressao")
      .eq("restaurante_id", staff.restauranteId)
      .eq("disponivel", true)
      .order("nome", { ascending: true }),
  ]);

  return {
    staff,
    mesas: mesasRes.data ?? [],
    sessoesAtivas: (sessoesRes.data ?? []).map((s) => ({
      ...s,
      valor_total: Number(s.valor_total),
    })),
    chamadosPendentes: chamadosRes.data ?? [],
    produtos: (produtosRes.data ?? []).map((p) => ({
      ...p,
      preco: Number(p.preco),
    })),
  };
}

export async function loadCaixaBootstrap(): Promise<CaixaBootstrapData | null> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) return null;

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : await createServerSupabaseClient();

  const [mesasRes, sessoesRes, chamadosRes, produtosRes] = await Promise.all([
    supabase
      .from("mesas")
      .select(
        "id, restaurante_id, numero_identificador, qr_code_token, status, sessao_atual_id, updated_at"
      )
      .eq("restaurante_id", staff.restauranteId)
      .order("numero_identificador", { ascending: true }),
    supabase
      .from("sessoes_mesa")
      .select(
        "id, restaurante_id, mesa_id, aberta_em, status, modo_fechamento, qtd_pessoas_divisao, meio_pagamento_caixa, valor_total"
      )
      .eq("restaurante_id", staff.restauranteId)
      .eq("status", "ativa")
      .order("aberta_em", { ascending: true }),
    supabase
      .from("chamados_garcom")
      .select(
        "id, restaurante_id, mesa_id, sessao_mesa_id, tipo, status, created_at"
      )
      .eq("restaurante_id", staff.restauranteId)
      .eq("tipo", "fechamento_conta")
      .eq("status", "pendente")
      .order("created_at", { ascending: true }),
    supabase
      .from("produtos")
      .select("id, nome")
      .eq("restaurante_id", staff.restauranteId),
  ]);

  const sessoesAtivas = (sessoesRes.data ?? []).map((s) => ({
    ...s,
    valor_total: Number(s.valor_total),
  }));

  const sessaoIds = sessoesAtivas.map((s) => s.id);
  const nomeProdutoMap = new Map(
    (produtosRes.data ?? []).map((p) => [p.id, p.nome])
  );

  let pedidosAtivos: PedidoResumoCaixa[] = [];

  if (sessaoIds.length > 0) {
    const { data: pedidosRows } = await supabase
      .from("pedidos")
      .select(
        "id, sessao_mesa_id, mesa_id, cliente_nome_opcional, status, created_at"
      )
      .eq("restaurante_id", staff.restauranteId)
      .in("sessao_mesa_id", sessaoIds)
      .neq("status", "cancelado")
      .order("created_at", { ascending: true });

    const pedidoIds = (pedidosRows ?? []).map((p) => p.id);
    const itensPorPedido = new Map<string, PedidoResumoCaixa["itens"]>();

    if (pedidoIds.length > 0) {
      const { data: itensRows } = await supabase
        .from("pedido_itens")
        .select(
          "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, subtotal, observacao"
        )
        .eq("restaurante_id", staff.restauranteId)
        .in("pedido_id", pedidoIds);

      for (const row of itensRows ?? []) {
        const list = itensPorPedido.get(row.pedido_id) ?? [];
        list.push({
          id: row.id,
          produto_id: row.produto_id,
          produto_nome:
            row.nome_produto_snapshot ||
            nomeProdutoMap.get(row.produto_id) ||
            "Item",
          quantidade: row.quantidade,
          preco_unitario: Number(row.preco_unitario),
          subtotal: Number(row.subtotal),
          observacao: row.observacao,
        });
        itensPorPedido.set(row.pedido_id, list);
      }
    }

    pedidosAtivos = (pedidosRows ?? []).map((p) => ({
      ...p,
      itens: itensPorPedido.get(p.id) ?? [],
    }));
  }

  return {
    staff,
    mesas: mesasRes.data ?? [],
    sessoesAtivas,
    chamadosFechamento: chamadosRes.data ?? [],
    pedidosAtivos,
  };
}
