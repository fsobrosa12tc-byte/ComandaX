import "server-only";

import { getAuthenticatedStaffContext } from "@/features/painel/data";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  FormatoImpressaoCozinha,
  Json,
  ModoOperacaoCozinha,
  SetorImpressao,
  StatusPedido,
} from "@/types/database.types";
import type { CozinhaBootstrapData, PedidoKanban, PedidoKanbanItem } from "./types";

function parseAdicionaisNomes(raw: Json): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is Record<string, Json> =>
        Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
    )
    .map((entry) => (typeof entry.nome === "string" ? entry.nome : ""))
    .filter(Boolean);
}

export async function loadCozinhaBootstrap(): Promise<CozinhaBootstrapData | null> {
  const staff = await getAuthenticatedStaffContext();
  if (!staff) return null;

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : await createServerSupabaseClient();

  let sequenciaPedidoAtual = 0;
  let modoOperacao: ModoOperacaoCozinha = "hibrido";
  let formatoImpressao: FormatoImpressaoCozinha = "80mm";

  const restRes = await supabase
    .from("restaurantes")
    .select(
      "sequencia_pedido_atual, modo_operacao_cozinha, formato_impressao_cozinha"
    )
    .eq("id", staff.restauranteId)
    .maybeSingle();

  if (!restRes.error && restRes.data) {
    sequenciaPedidoAtual = Number(restRes.data.sequencia_pedido_atual ?? 0);
    modoOperacao = restRes.data.modo_operacao_cozinha ?? "hibrido";
    formatoImpressao = restRes.data.formato_impressao_cozinha ?? "80mm";
  }

  const cutoffEntreguesIso = new Date(
    Date.now() - 14 * 60 * 60 * 1000
  ).toISOString();

  const [mesasRes, produtosRes] = await Promise.all([
    supabase
      .from("mesas")
      .select("id, numero_identificador")
      .eq("restaurante_id", staff.restauranteId),
    supabase
      .from("produtos")
      .select("id, setor_impressao")
      .eq("restaurante_id", staff.restauranteId),
  ]);

  const mesaMap = new Map(
    (mesasRes.data ?? []).map((m) => [m.id, m.numero_identificador])
  );
  const setorProdutoMap = new Map<string, SetorImpressao>(
    (produtosRes.data ?? []).map((p) => [p.id, p.setor_impressao])
  );

  let pedidosRows: Array<{
    id: string;
    restaurante_id: string;
    mesa_id: string;
    numero_sequencial: number;
    numero_pedido_dia?: number | null;
    status: StatusPedido;
    cliente_nome_opcional: string | null;
    lancado_por_garcom_id: string | null;
    observacao_geral: string | null;
    created_at: string;
  }> = [];

  const withDiaRes = await supabase
    .from("pedidos")
    .select(
      "id, restaurante_id, mesa_id, numero_sequencial, numero_pedido_dia, status, cliente_nome_opcional, lancado_por_garcom_id, observacao_geral, created_at"
    )
    .eq("restaurante_id", staff.restauranteId)
    .neq("status", "cancelado")
    .order("created_at", { ascending: true })
    .limit(180);

  if (withDiaRes.error) {
    const fallbackRes = await supabase
      .from("pedidos")
      .select(
        "id, restaurante_id, mesa_id, numero_sequencial, status, cliente_nome_opcional, lancado_por_garcom_id, observacao_geral, created_at"
      )
      .eq("restaurante_id", staff.restauranteId)
      .neq("status", "cancelado")
      .order("created_at", { ascending: true })
      .limit(180);
    pedidosRows = fallbackRes.data ?? [];
  } else {
    pedidosRows = withDiaRes.data ?? [];
  }

  const relevantes = pedidosRows.filter(
    (p) => p.status !== "entregue" || p.created_at >= cutoffEntreguesIso
  );

  const pedidoIds = relevantes.map((p) => p.id);
  const itensPorPedido = new Map<string, PedidoKanbanItem[]>();

  if (pedidoIds.length > 0) {
    const { data: itensRows } = await supabase
      .from("pedido_itens")
      .select(
        "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, adicionais_selecionados, observacao"
      )
      .eq("restaurante_id", staff.restauranteId)
      .in("pedido_id", pedidoIds)
      .order("created_at", { ascending: true });

    for (const row of itensRows ?? []) {
      const list = itensPorPedido.get(row.pedido_id) ?? [];
      list.push({
        id: row.id,
        pedido_id: row.pedido_id,
        produto_id: row.produto_id,
        produto_nome: row.nome_produto_snapshot || "Item",
        setor_impressao: setorProdutoMap.get(row.produto_id) ?? "cozinha",
        quantidade: row.quantidade,
        adicionais: parseAdicionaisNomes(row.adicionais_selecionados),
        observacao: row.observacao,
      });
      itensPorPedido.set(row.pedido_id, list);
    }
  }

  const pedidos: PedidoKanban[] = relevantes.map((p) => ({
    id: p.id,
    restaurante_id: p.restaurante_id,
    mesa_id: p.mesa_id,
    mesa_numero: mesaMap.get(p.mesa_id) ?? "—",
    numero_sequencial: p.numero_sequencial,
    numero_pedido_dia: p.numero_pedido_dia ?? p.numero_sequencial,
    status: p.status,
    cliente_nome_opcional: p.cliente_nome_opcional,
    lancado_por_garcom_id: p.lancado_por_garcom_id,
    observacao_geral: p.observacao_geral,
    created_at: p.created_at,
    itens: itensPorPedido.get(p.id) ?? [],
  }));

  if (restRes.error && pedidos.length > 0) {
    sequenciaPedidoAtual = Math.max(
      ...pedidos.map((p) => p.numero_pedido_dia ?? p.numero_sequencial ?? 0)
    );
  }

  return {
    staff,
    sequenciaPedidoAtual,
    modoOperacao,
    formatoImpressao,
    pedidos,
  };
}
