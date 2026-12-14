import { loadCardapioRestaurante } from "@/features/mesa/data";
import type { SolicitacaoFechamentoPayload } from "@/features/mesa/types";
import { isMasterAccount } from "@/lib/auth/master";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";
import type {
  CaixaBootstrapData,
  PagamentoSessaoResumo,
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

  const [mesasRes, sessoesRes, chamadosWithDestinoRes, cardapio] =
    await Promise.all([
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
          "id, restaurante_id, mesa_id, mesa_destino_id, sessao_mesa_id, tipo, status, created_at"
        )
        .eq("restaurante_id", staff.restauranteId)
        .eq("status", "pendente")
        .order("created_at", { ascending: true }),
      loadCardapioRestaurante(supabase, staff.restauranteId),
    ]);

  let chamadosRows: Array<{
    id: string;
    restaurante_id: string;
    mesa_id: string;
    mesa_destino_id?: string | null;
    sessao_mesa_id: string | null;
    tipo: "abertura_mesa" | "atendimento" | "fechamento_conta" | "troca_mesa";
    status: "pendente" | "atendido";
    created_at: string;
  }> = [];

  if (chamadosWithDestinoRes.error) {
    const fallbackChamados = await supabase
      .from("chamados_garcom")
      .select(
        "id, restaurante_id, mesa_id, sessao_mesa_id, tipo, status, created_at"
      )
      .eq("restaurante_id", staff.restauranteId)
      .eq("status", "pendente")
      .order("created_at", { ascending: true });
    chamadosRows = fallbackChamados.data ?? [];
  } else {
    chamadosRows = chamadosWithDestinoRes.data ?? [];
  }

  const sessoesAtivas = (sessoesRes.data ?? []).map((s) => ({
    ...s,
    valor_total: Number(s.valor_total),
  }));

  const sessaoIdsAtivas = sessoesAtivas.map((s) => s.id);
  const sessaoIdsComConsumoSet = new Set<string>();
  for (const s of sessoesAtivas) {
    if (s.valor_total > 0) {
      sessaoIdsComConsumoSet.add(s.id);
    }
  }
  if (sessaoIdsAtivas.length > 0) {
    const { data: pedidosAtivos } = await supabase
      .from("pedidos")
      .select("sessao_mesa_id")
      .eq("restaurante_id", staff.restauranteId)
      .in("sessao_mesa_id", sessaoIdsAtivas)
      .neq("status", "cancelado");
    for (const p of pedidosAtivos ?? []) {
      sessaoIdsComConsumoSet.add(p.sessao_mesa_id);
    }
  }

  return {
    staff,
    mesas: mesasRes.data ?? [],
    sessoesAtivas,
    sessaoIdsComConsumo: Array.from(sessaoIdsComConsumoSet),
    chamadosPendentes: chamadosRows,
    categorias: cardapio.categorias,
    produtos: cardapio.produtos.filter((p) => p.disponivel),
  };
}

function parseSolicitacaoFechamento(
  raw: Json | null | undefined
): SolicitacaoFechamentoPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, Json | undefined>;
  const modo = obj.modo;
  if (modo !== "integral" && modo !== "igualitario" && modo !== "por_itens") {
    return null;
  }
  const itensIds = Array.isArray(obj.itens_ids)
    ? obj.itens_ids.filter((id): id is string => typeof id === "string")
    : [];
  return {
    modo,
    itens_ids: itensIds,
    valor_itens_selecionados:
      typeof obj.valor_itens_selecionados === "number"
        ? obj.valor_itens_selecionados
        : undefined,
    valor_solicitado:
      typeof obj.valor_solicitado === "number" ? obj.valor_solicitado : 0,
    pagador_nome:
      typeof obj.pagador_nome === "string" ? obj.pagador_nome : null,
    qtd_pessoas:
      typeof obj.qtd_pessoas === "number" ? obj.qtd_pessoas : undefined,
    solicitado_em:
      typeof obj.solicitado_em === "string"
        ? obj.solicitado_em
        : new Date().toISOString(),
  };
}

export async function loadCaixaBootstrap(): Promise<CaixaBootstrapData | null> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) return null;

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : await createServerSupabaseClient();

  const sessoesWithSolPromise = supabase
    .from("sessoes_mesa")
    .select(
      "id, restaurante_id, mesa_id, aberta_em, status, modo_fechamento, qtd_pessoas_divisao, meio_pagamento_caixa, valor_total, itens_selecionados_fechamento, solicitacao_fechamento"
    )
    .eq("restaurante_id", staff.restauranteId)
    .eq("status", "ativa")
    .order("aberta_em", { ascending: true });

  const [mesasRes, sessoesResInitial, chamadosRes, produtosRes] =
    await Promise.all([
      supabase
        .from("mesas")
        .select(
          "id, restaurante_id, numero_identificador, qr_code_token, status, sessao_atual_id, updated_at"
        )
        .eq("restaurante_id", staff.restauranteId)
        .order("numero_identificador", { ascending: true }),
      sessoesWithSolPromise,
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

  let sessoesRows: Array<{
    id: string;
    restaurante_id: string;
    mesa_id: string;
    aberta_em: string;
    status: "ativa" | "encerrada";
    modo_fechamento: "integral" | "igualitario" | "por_itens" | null;
    qtd_pessoas_divisao: number | null;
    meio_pagamento_caixa: "credito" | "debito" | "pix" | "dinheiro" | null;
    valor_total: number;
    itens_selecionados_fechamento?: Json | null;
    solicitacao_fechamento?: Json | null;
  }> = [];

  if (sessoesResInitial.error) {
    const fallbackSessoes = await supabase
      .from("sessoes_mesa")
      .select(
        "id, restaurante_id, mesa_id, aberta_em, status, modo_fechamento, qtd_pessoas_divisao, meio_pagamento_caixa, valor_total, itens_selecionados_fechamento"
      )
      .eq("restaurante_id", staff.restauranteId)
      .eq("status", "ativa")
      .order("aberta_em", { ascending: true });
    sessoesRows = fallbackSessoes.data ?? [];
  } else {
    sessoesRows = sessoesResInitial.data ?? [];
  }

  const sessoesAtivas = sessoesRows.map((s) => ({
    id: s.id,
    restaurante_id: s.restaurante_id,
    mesa_id: s.mesa_id,
    aberta_em: s.aberta_em,
    status: s.status,
    modo_fechamento: s.modo_fechamento,
    qtd_pessoas_divisao: s.qtd_pessoas_divisao,
    meio_pagamento_caixa: s.meio_pagamento_caixa,
    valor_total: Number(s.valor_total),
    solicitacao_fechamento: parseSolicitacaoFechamento(
      s.solicitacao_fechamento ?? s.itens_selecionados_fechamento
    ),
  }));

  const sessaoIds = sessoesAtivas.map((s) => s.id);
  const nomeProdutoMap = new Map(
    (produtosRes.data ?? []).map((p) => [p.id, p.nome])
  );

  let pedidosAtivos: PedidoResumoCaixa[] = [];
  let pagamentosSessao: PagamentoSessaoResumo[] = [];

  if (sessaoIds.length > 0) {
    const [pedidosRes, pagamentosRes] = await Promise.all([
      supabase
        .from("pedidos")
        .select(
          "id, sessao_mesa_id, mesa_id, cliente_nome_opcional, status, created_at"
        )
        .eq("restaurante_id", staff.restauranteId)
        .in("sessao_mesa_id", sessaoIds)
        .neq("status", "cancelado")
        .order("created_at", { ascending: true }),
      supabase
        .from("pagamentos_sessao")
        .select(
          "id, sessao_mesa_id, tipo, meio_pagamento, valor_recebido, pagador_nome, created_at"
        )
        .eq("restaurante_id", staff.restauranteId)
        .in("sessao_mesa_id", sessaoIds)
        .order("created_at", { ascending: true }),
    ]);

    if (!pagamentosRes.error && pagamentosRes.data) {
      pagamentosSessao = pagamentosRes.data.map((p) => ({
        ...p,
        valor_recebido: Number(p.valor_recebido ?? 0),
      }));
    }

    const pedidosRows = pedidosRes.data;
    const pedidoIds = (pedidosRows ?? []).map((p) => p.id);
    const itensPorPedido = new Map<string, PedidoResumoCaixa["itens"]>();

    if (pedidoIds.length > 0) {
      let itensRows: Array<{
        id: string;
        pedido_id: string;
        produto_id: string;
        nome_produto_snapshot: string;
        quantidade: number;
        preco_unitario: number;
        subtotal: number;
        observacao: string | null;
        adicionais_selecionados?: Json;
        pago?: boolean;
        pago_em?: string | null;
        pagador_nome?: string | null;
        valor_pago?: number | null;
      }> | null = null;

      const withValorPagoRes = await supabase
        .from("pedido_itens")
        .select(
          "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, subtotal, observacao, adicionais_selecionados, pago, pago_em, pagador_nome, valor_pago"
        )
        .eq("restaurante_id", staff.restauranteId)
        .in("pedido_id", pedidoIds);

      if (withValorPagoRes.error) {
        const withPagoRes = await supabase
          .from("pedido_itens")
          .select(
            "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, subtotal, observacao, adicionais_selecionados, pago, pago_em, pagador_nome"
          )
          .eq("restaurante_id", staff.restauranteId)
          .in("pedido_id", pedidoIds);
        if (withPagoRes.error) {
          const fallbackRes = await supabase
            .from("pedido_itens")
            .select(
              "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, subtotal, observacao, adicionais_selecionados"
            )
            .eq("restaurante_id", staff.restauranteId)
            .in("pedido_id", pedidoIds);
          itensRows = fallbackRes.data;
        } else {
          itensRows = withPagoRes.data;
        }
      } else {
        itensRows = withValorPagoRes.data;
      }

      for (const row of itensRows ?? []) {
        const adicionaisRaw = Array.isArray(row.adicionais_selecionados)
          ? row.adicionais_selecionados
          : [];
        const adicionais = adicionaisRaw
          .filter(
            (entry): entry is Record<string, Json> =>
              Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
          )
          .map((entry) => (typeof entry.nome === "string" ? entry.nome : ""))
          .filter(Boolean);

        const subtotalNum = Number(row.subtotal);
        const pagoBool = Boolean(row.pago);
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
          subtotal: subtotalNum,
          observacao: row.observacao,
          adicionais,
          pago: pagoBool,
          pago_em: row.pago_em ?? null,
          pagador_nome: row.pagador_nome ?? null,
          valor_pago: Number(row.valor_pago ?? (pagoBool ? subtotalNum : 0)),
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
    pagamentosSessao,
  };
}
