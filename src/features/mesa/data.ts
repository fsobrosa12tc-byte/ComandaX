import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";
import type {
  AdicionalSelecionado,
  CategoriaPublica,
  GrupoAdicionalComItens,
  ItemAdicionalPublico,
  MesaBootstrapData,
  PedidoComItens,
  PedidoItemComProduto,
  ProdutoComAdicionais,
} from "./types";

function parseAdicionais(raw: Json): AdicionalSelecionado[] {
  if (!Array.isArray(raw)) return [];
  const parsed: AdicionalSelecionado[] = [];
  for (const entry of raw) {
    if (
      entry &&
      typeof entry === "object" &&
      !Array.isArray(entry) &&
      typeof entry.nome === "string"
    ) {
      parsed.push({
        grupo_id: typeof entry.grupo_id === "string" ? entry.grupo_id : "",
        grupo_nome: typeof entry.grupo_nome === "string" ? entry.grupo_nome : "",
        item_id: typeof entry.item_id === "string" ? entry.item_id : "",
        nome: entry.nome,
        preco_acrescimo:
          typeof entry.preco_acrescimo === "number" ? entry.preco_acrescimo : 0,
      });
    }
  }
  return parsed;
}

export async function loadMesaBootstrap(
  slug: string,
  token: string
): Promise<MesaBootstrapData | null> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return null;
  }

  const supabase = await createServerSupabaseClient();

  const { data: restaurante, error: restError } = await supabase
    .from("restaurantes")
    .select("id, nome, slug, logo_url, ativo, ia_upsell_ativa")
    .eq("slug", slug)
    .eq("ativo", true)
    .maybeSingle();

  if (restError || !restaurante) {
    return null;
  }

  const { data: mesa, error: mesaError } = await supabase
    .from("mesas")
    .select(
      "id, restaurante_id, numero_identificador, qr_code_token, status, sessao_atual_id"
    )
    .eq("restaurante_id", restaurante.id)
    .eq("qr_code_token", token)
    .maybeSingle();

  if (mesaError || !mesa) {
    return null;
  }

  const [
    sessaoResult,
    chamadoAberturaResult,
    categoriasResult,
    produtosResult,
    gruposResult,
    itensAdicionaisResult,
  ] = await Promise.all([
    mesa.sessao_atual_id
      ? supabase
          .from("sessoes_mesa")
          .select(
            "id, restaurante_id, mesa_id, status, aberta_em, modo_fechamento, qtd_pessoas_divisao, valor_total"
          )
          .eq("id", mesa.sessao_atual_id)
          .eq("restaurante_id", restaurante.id)
          .eq("status", "ativa")
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("chamados_garcom")
      .select("id")
      .eq("restaurante_id", restaurante.id)
      .eq("mesa_id", mesa.id)
      .eq("tipo", "abertura_mesa")
      .eq("status", "pendente")
      .limit(1)
      .maybeSingle(),
    supabase
      .from("categorias")
      .select("id, nome, descricao, ordem")
      .eq("restaurante_id", restaurante.id)
      .eq("ativa", true)
      .order("ordem", { ascending: true }),
    supabase
      .from("produtos")
      .select(
        "id, restaurante_id, categoria_id, nome, descricao, preco, imagem_url, disponivel, destino_impressao, tags_combinacao, ordem"
      )
      .eq("restaurante_id", restaurante.id)
      .order("ordem", { ascending: true }),
    supabase
      .from("grupos_adicionais")
      .select("id, produto_id, nome, min_escolhas, max_escolhas, ordem")
      .eq("restaurante_id", restaurante.id)
      .order("ordem", { ascending: true }),
    supabase
      .from("itens_adicionais")
      .select(
        "id, grupo_adicional_id, nome, preco_acrescimo, disponivel, ordem"
      )
      .eq("restaurante_id", restaurante.id)
      .order("ordem", { ascending: true }),
  ]);

  const sessaoAtiva = sessaoResult.data ?? null;
  const aberturaSolicitada =
    Boolean(chamadoAberturaResult.data) || mesa.status === "aguardando_abertura";

  const itensPorGrupo = new Map<string, ItemAdicionalPublico[]>();
  for (const item of itensAdicionaisResult.data ?? []) {
    const list = itensPorGrupo.get(item.grupo_adicional_id) ?? [];
    list.push({
      ...item,
      preco_acrescimo: Number(item.preco_acrescimo),
    });
    itensPorGrupo.set(item.grupo_adicional_id, list);
  }

  const gruposPorProduto = new Map<string, GrupoAdicionalComItens[]>();
  for (const grupo of gruposResult.data ?? []) {
    const list = gruposPorProduto.get(grupo.produto_id) ?? [];
    list.push({
      ...grupo,
      itens: itensPorGrupo.get(grupo.id) ?? [],
    });
    gruposPorProduto.set(grupo.produto_id, list);
  }

  const produtos: ProdutoComAdicionais[] = (produtosResult.data ?? []).map(
    (prod) => ({
      ...prod,
      preco: Number(prod.preco),
      grupos_adicionais: gruposPorProduto.get(prod.id) ?? [],
    })
  );

  const nomeProdutoPorId = new Map(produtos.map((p) => [p.id, p.nome]));
  let pedidos: PedidoComItens[] = [];

  if (sessaoAtiva) {
    const { data: pedidosRows } = await supabase
      .from("pedidos")
      .select(
        "id, restaurante_id, sessao_mesa_id, mesa_id, cliente_nome_opcional, origem_ia_upsell, status, observacoes, created_at"
      )
      .eq("restaurante_id", restaurante.id)
      .eq("sessao_mesa_id", sessaoAtiva.id)
      .order("created_at", { ascending: false });

    const pedidoIds = (pedidosRows ?? []).map((p) => p.id);
    const itensPorPedido = new Map<string, PedidoItemComProduto[]>();

    if (pedidoIds.length > 0) {
      const { data: itensRows } = await supabase
        .from("pedido_itens")
        .select(
          "id, pedido_id, produto_id, quantidade, preco_unitario, adicionais_selecionados, observacao_item, subtotal, created_at"
        )
        .eq("restaurante_id", restaurante.id)
        .in("pedido_id", pedidoIds)
        .order("created_at", { ascending: true });

      for (const row of itensRows ?? []) {
        const list = itensPorPedido.get(row.pedido_id) ?? [];
        list.push({
          id: row.id,
          pedido_id: row.pedido_id,
          produto_id: row.produto_id,
          produto_nome: nomeProdutoPorId.get(row.produto_id) ?? "Item",
          quantidade: row.quantidade,
          preco_unitario: Number(row.preco_unitario),
          adicionais_selecionados: parseAdicionais(row.adicionais_selecionados),
          observacao_item: row.observacao_item,
          subtotal: Number(row.subtotal),
          created_at: row.created_at,
        });
        itensPorPedido.set(row.pedido_id, list);
      }
    }

    pedidos = (pedidosRows ?? []).map((p) => ({
      ...p,
      itens: itensPorPedido.get(p.id) ?? [],
    }));
  }

  const categorias: CategoriaPublica[] = categoriasResult.data ?? [];

  return {
    restaurante,
    mesa,
    sessaoAtiva: sessaoAtiva
      ? {
          ...sessaoAtiva,
          valor_total: Number(sessaoAtiva.valor_total),
        }
      : null,
    aberturaSolicitada,
    categorias,
    produtos,
    pedidos,
  };
}
