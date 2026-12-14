import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  UPSELL_STRICT_TIMEOUT_MS,
  UpsellRequestSchema,
  generateContextualUpsell,
  type UpsellCatalogProduct,
} from "@/services/ai";

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { enabled: false, suggestions: [], error: "Payload JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = UpsellRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        enabled: false,
        suggestions: [],
        error: "Parâmetros inválidos para recomendação.",
      },
      { status: 400 }
    );
  }

  const { restauranteId, itensCarrinho } = parsed.data;

  // Grounding estrito no banco: usa sempre produtos reais ativos do restaurante
  let produtosReais: UpsellCatalogProduct[] = [];
  let restauranteAtivo = false;
  let iaUpsellAtiva = false;

  try {
    const db = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminSupabaseClient()
      : await createServerSupabaseClient();

    const { data: restaurante, error: restError } = await db
      .from("restaurantes")
      .select("id, ativo, plano, ia_upsell_ativa")
      .eq("id", restauranteId)
      .eq("ativo", true)
      .maybeSingle();

    if (restError || !restaurante) {
      return NextResponse.json(
        { enabled: false, source: "disabled", suggestions: [] },
        { status: 200 }
      );
    }

    restauranteAtivo = Boolean(restaurante.ativo);
    iaUpsellAtiva = Boolean(restaurante.ia_upsell_ativa);

    if (!restauranteAtivo || !iaUpsellAtiva) {
      return NextResponse.json(
        { enabled: false, source: "disabled", suggestions: [] },
        { status: 200 }
      );
    }

    const [{ data: produtosRows, error: prodErr }, { data: categoriasRows }] =
      await Promise.all([
        db
          .from("produtos")
          .select(
            "id, nome, descricao, preco, foto_url, tags_ia, setor_impressao, categoria_id"
          )
          .eq("restaurante_id", restauranteId)
          .eq("disponivel", true)
          .order("ordem", { ascending: true })
          .limit(60),
        db
          .from("categorias")
          .select("id, nome")
          .eq("restaurante_id", restauranteId)
          .eq("ativa", true),
      ]);

    if (prodErr || !produtosRows) {
      return NextResponse.json(
        { enabled: true, source: "deterministic", suggestions: [] },
        { status: 200 }
      );
    }

    const categoriaNomeMap = new Map(
      (categoriasRows ?? []).map((c) => [c.id, c.nome])
    );

    produtosReais = produtosRows.map((p) => ({
      produtoId: p.id,
      nome: p.nome,
      descricao: p.descricao ?? null,
      preco: Number(p.preco),
      categoriaNome: categoriaNomeMap.get(p.categoria_id) ?? undefined,
      destinoImpressao: p.setor_impressao,
      tagsCombinacao: Array.isArray(p.tags_ia) ? p.tags_ia : [],
      imagemUrl: p.foto_url ?? null,
      vendasRecentes: 0,
    }));
  } catch {
    return NextResponse.json(
      { enabled: false, source: "disabled", suggestions: [] },
      { status: 200 }
    );
  }

  const cartIds = new Set(itensCarrinho.map((item) => item.produtoId));
  const candidatosForaCarrinho = produtosReais.filter(
    (p) => !cartIds.has(p.produtoId)
  );

  // Regra anti-alucinação: menos de 2 produtos ou nenhum complementar fora do carrinho -> []
  if (produtosReais.length < 2 || candidatosForaCarrinho.length === 0) {
    return NextResponse.json(
      {
        enabled: true,
        source: "deterministic",
        model: "grounding-empty",
        latencyMs: 0,
        suggestions: [],
      },
      { status: 200 }
    );
  }

  const realById = new Map(produtosReais.map((p) => [p.produtoId, p]));
  const carrinhoAncorado = itensCarrinho.map((item) => {
    const oficial = realById.get(item.produtoId);
    return oficial
      ? {
          ...item,
          nome: oficial.nome,
          preco: oficial.preco,
          tagsCombinacao: oficial.tagsCombinacao,
        }
      : item;
  });

  const result = await generateContextualUpsell(
    {
      itensCarrinho: carrinhoAncorado,
      produtosDisponiveis: produtosReais,
    },
    { totalTimeoutMs: UPSELL_STRICT_TIMEOUT_MS }
  );

  return NextResponse.json(result, { status: 200 });
}
