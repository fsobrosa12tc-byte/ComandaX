import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";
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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
      const preco =
        typeof entry.preco_adicional === "number"
          ? entry.preco_adicional
          : typeof entry.preco_acrescimo === "number"
            ? entry.preco_acrescimo
            : 0;
      parsed.push({
        grupo_id: typeof entry.grupo_id === "string" ? entry.grupo_id : "",
        grupo_nome: typeof entry.grupo_nome === "string" ? entry.grupo_nome : "",
        item_id: typeof entry.item_id === "string" ? entry.item_id : "",
        nome: entry.nome,
        preco_adicional: preco,
      });
    }
  }
  return parsed;
}

export async function loadCardapioRestaurante(
  supabase: SupabaseClient<Database>,
  restauranteId: string
): Promise<{
  categorias: CategoriaPublica[];
  produtos: ProdutoComAdicionais[];
}> {
  const [categoriasResult, produtosResult, gruposResult, produtoGruposResult, itensAdicionaisResult] =
    await Promise.all([
      supabase
        .from("categorias")
        .select("id, nome, descricao, ordem")
        .eq("restaurante_id", restauranteId)
        .eq("ativa", true)
        .order("ordem", { ascending: true }),
      supabase
        .from("produtos")
        .select(
          "id, restaurante_id, categoria_id, nome, descricao, preco, foto_url, disponivel, setor_impressao, tags_ia, ordem"
        )
        .eq("restaurante_id", restauranteId)
        .order("ordem", { ascending: true }),
      supabase
        .from("grupos_adicionais")
        .select("id, nome, min_escolhas, max_escolhas")
        .eq("restaurante_id", restauranteId),
      supabase
        .from("produto_grupos_adicionais")
        .select("produto_id, grupo_id, ordem")
        .eq("restaurante_id", restauranteId)
        .order("ordem", { ascending: true }),
      supabase
        .from("itens_adicionais")
        .select("id, grupo_id, nome, preco_adicional, disponivel")
        .eq("restaurante_id", restauranteId),
    ]);

  const itensPorGrupo = new Map<string, ItemAdicionalPublico[]>();
  for (const item of itensAdicionaisResult.data ?? []) {
    const list = itensPorGrupo.get(item.grupo_id) ?? [];
    list.push({
      ...item,
      preco_adicional: Number(item.preco_adicional),
    });
    itensPorGrupo.set(item.grupo_id, list);
  }

  const grupoById = new Map(
    (gruposResult.data ?? []).map((g) => [g.id, g])
  );

  const gruposPorProduto = new Map<string, GrupoAdicionalComItens[]>();
  for (const link of produtoGruposResult.data ?? []) {
    const grupo = grupoById.get(link.grupo_id);
    if (!grupo) continue;
    const list = gruposPorProduto.get(link.produto_id) ?? [];
    list.push({
      id: grupo.id,
      produto_id: link.produto_id,
      nome: grupo.nome,
      min_escolhas: grupo.min_escolhas,
      max_escolhas: grupo.max_escolhas,
      ordem: link.ordem,
      itens: itensPorGrupo.get(grupo.id) ?? [],
    });
    gruposPorProduto.set(link.produto_id, list);
  }

  const produtos: ProdutoComAdicionais[] = (produtosResult.data ?? []).map(
    (prod) => ({
      ...prod,
      preco: Number(prod.preco),
      tags_ia: prod.tags_ia ?? [],
      grupos_adicionais: gruposPorProduto.get(prod.id) ?? [],
    })
  );

  return {
    categorias: categoriasResult.data ?? [],
    produtos,
  };
}

export async function loadMesaBootstrap(
  slug: string,
  token: string
): Promise<MesaBootstrapData | null> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    (!process.env.SUPABASE_SERVICE_ROLE_KEY &&
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ) {
    return null;
  }

  let normalizedSlug = slug;
  let normalizedToken = token;
  try {
    normalizedSlug = decodeURIComponent(slug).trim().toLowerCase();
    normalizedToken = decodeURIComponent(token).trim();
  } catch {
    normalizedSlug = slug.trim().toLowerCase();
    normalizedToken = token.trim();
  }

  if (!normalizedSlug || !normalizedToken) {
    return null;
  }

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : await createServerSupabaseClient();

  const { data: restaurante, error: restError } = await supabase
    .from("restaurantes")
    .select("id, nome, slug, logo_url, ativo, ia_upsell_ativa")
    .eq("slug", normalizedSlug)
    .eq("ativo", true)
    .maybeSingle();

  if (restError || !restaurante) {
    return null;
  }

  // Busca resiliente: primeiro por qr_code_token (mesa ativa), depois fallback por mesa.id se UUID
  let { data: mesa, error: mesaError } = await supabase
    .from("mesas")
    .select(
      "id, restaurante_id, numero_identificador, qr_code_token, status, sessao_atual_id, ativa"
    )
    .eq("restaurante_id", restaurante.id)
    .eq("qr_code_token", normalizedToken)
    .eq("ativa", true)
    .maybeSingle();

  if (!mesa && UUID_REGEX.test(normalizedToken)) {
    const fallbackRes = await supabase
      .from("mesas")
      .select(
        "id, restaurante_id, numero_identificador, qr_code_token, status, sessao_atual_id, ativa"
      )
      .eq("restaurante_id", restaurante.id)
      .eq("id", normalizedToken)
      .eq("ativa", true)
      .maybeSingle();
    mesa = fallbackRes.data;
    mesaError = fallbackRes.error;
  }

  if (mesaError || !mesa) {
    return null;
  }

  const [sessaoResult, chamadoAberturaResult, cardapio] = await Promise.all([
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
    loadCardapioRestaurante(supabase, restaurante.id),
  ]);

  const sessaoAtiva = sessaoResult.data ?? null;
  const aberturaSolicitada =
    Boolean(chamadoAberturaResult.data) || mesa.status === "aguardando_abertura";

  const { categorias, produtos } = cardapio;

  const nomeProdutoPorId = new Map(produtos.map((p) => [p.id, p.nome]));
  let pedidos: PedidoComItens[] = [];

  let totalPagoParcialValor = 0;

  if (sessaoAtiva) {
    const { data: pagValorRows, error: pagValorErr } = await supabase
      .from("pagamentos_sessao")
      .select("valor_recebido")
      .eq("restaurante_id", restaurante.id)
      .eq("sessao_mesa_id", sessaoAtiva.id)
      .eq("tipo", "parcial_valor");

    if (!pagValorErr && pagValorRows) {
      totalPagoParcialValor = Number(
        pagValorRows
          .reduce((acc, row) => acc + Number(row.valor_recebido ?? 0), 0)
          .toFixed(2)
      );
    }

    let pedidosRows: Array<{
      id: string;
      numero_sequencial: number;
      numero_pedido_dia?: number | null;
      restaurante_id: string;
      sessao_mesa_id: string;
      mesa_id: string;
      cliente_nome_opcional: string | null;
      status: PedidoComItens["status"];
      observacao_geral: string | null;
      created_at: string;
    }> | null = null;

    const withDiaRes = await supabase
      .from("pedidos")
      .select(
        "id, numero_sequencial, numero_pedido_dia, restaurante_id, sessao_mesa_id, mesa_id, cliente_nome_opcional, status, observacao_geral, created_at"
      )
      .eq("restaurante_id", restaurante.id)
      .eq("sessao_mesa_id", sessaoAtiva.id)
      .order("created_at", { ascending: false });

    if (withDiaRes.error) {
      const fallbackRes = await supabase
        .from("pedidos")
        .select(
          "id, numero_sequencial, restaurante_id, sessao_mesa_id, mesa_id, cliente_nome_opcional, status, observacao_geral, created_at"
        )
        .eq("restaurante_id", restaurante.id)
        .eq("sessao_mesa_id", sessaoAtiva.id)
        .order("created_at", { ascending: false });
      pedidosRows = fallbackRes.data;
    } else {
      pedidosRows = withDiaRes.data;
    }

    const pedidoIds = (pedidosRows ?? []).map((p) => p.id);
    const itensPorPedido = new Map<string, PedidoItemComProduto[]>();

    if (pedidoIds.length > 0) {
      let itensRows: Array<{
        id: string;
        pedido_id: string;
        produto_id: string;
        nome_produto_snapshot: string;
        quantidade: number;
        preco_unitario: number;
        adicionais_selecionados: Json;
        observacao: string | null;
        origem_ia_upsell: boolean;
        pago?: boolean;
        pago_em?: string | null;
        pagador_nome?: string | null;
        valor_pago?: number | null;
        subtotal: number;
        created_at: string;
      }> | null = null;

      const withPagoRes = await supabase
        .from("pedido_itens")
        .select(
          "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, adicionais_selecionados, observacao, origem_ia_upsell, pago, pago_em, pagador_nome, valor_pago, subtotal, created_at"
        )
        .eq("restaurante_id", restaurante.id)
        .in("pedido_id", pedidoIds)
        .order("created_at", { ascending: true });

      if (withPagoRes.error) {
        const withPagoBaseRes = await supabase
          .from("pedido_itens")
          .select(
            "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, adicionais_selecionados, observacao, origem_ia_upsell, pago, pago_em, pagador_nome, subtotal, created_at"
          )
          .eq("restaurante_id", restaurante.id)
          .in("pedido_id", pedidoIds)
          .order("created_at", { ascending: true });
        if (withPagoBaseRes.error) {
          const fallbackRes = await supabase
            .from("pedido_itens")
            .select(
              "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, adicionais_selecionados, observacao, origem_ia_upsell, subtotal, created_at"
            )
            .eq("restaurante_id", restaurante.id)
            .in("pedido_id", pedidoIds)
            .order("created_at", { ascending: true });
          itensRows = fallbackRes.data;
        } else {
          itensRows = withPagoBaseRes.data;
        }
      } else {
        itensRows = withPagoRes.data;
      }

      for (const row of itensRows ?? []) {
        const list = itensPorPedido.get(row.pedido_id) ?? [];
        const subtotalNum = Number(row.subtotal);
        const pagoBool = Boolean(row.pago);
        list.push({
          id: row.id,
          pedido_id: row.pedido_id,
          produto_id: row.produto_id,
          produto_nome:
            row.nome_produto_snapshot ||
            nomeProdutoPorId.get(row.produto_id) ||
            "Item",
          quantidade: row.quantidade,
          preco_unitario: Number(row.preco_unitario),
          adicionais_selecionados: parseAdicionais(row.adicionais_selecionados),
          observacao: row.observacao,
          origem_ia_upsell: row.origem_ia_upsell,
          pago: pagoBool,
          pago_em: row.pago_em ?? null,
          pagador_nome: row.pagador_nome ?? null,
          valor_pago: Number(row.valor_pago ?? (pagoBool ? subtotalNum : 0)),
          subtotal: subtotalNum,
          created_at: row.created_at,
        });
        itensPorPedido.set(row.pedido_id, list);
      }
    }

    pedidos = (pedidosRows ?? []).map((p) => {
      const itens = itensPorPedido.get(p.id) ?? [];
      return {
        ...p,
        origem_ia_upsell: itens.some((i) => i.origem_ia_upsell),
        itens,
      };
    });
  }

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
    totalPagoParcialValor,
    categorias,
    produtos,
    pedidos,
  };
}
