import {
  invokeStructuredMultiModel,
  type ModelSource,
  type StructuredRouterOptions,
} from "./router.ts";
import {
  UpsellStructuredOutputSchema,
  type EnrichedUpsellSuggestion,
  type UpsellCartItem,
  type UpsellCatalogProduct,
} from "./schemas.ts";

export const UPSELL_STRICT_TIMEOUT_MS = 1400;

export interface UpsellEngineResult {
  enabled: true;
  source: ModelSource;
  model: string;
  latencyMs: number;
  suggestions: EnrichedUpsellSuggestion[];
}

const COMPLEMENTARY_KEYWORDS = [
  "bebida",
  "drink",
  "chopp",
  "cerveja",
  "suco",
  "refrigerante",
  "sobremesa",
  "doce",
  "porcao",
  "porção",
  "batata",
  "acompanhamento",
  "entrada",
  "molho",
];

function formatPricePtBr(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

function scoreComplementaryProduct(
  product: UpsellCatalogProduct,
  cartTags: Set<string>,
  hasDrinkInCart: boolean
): number {
  let score = Math.min(product.vendasRecentes ?? 0, 50);

  if (product.destinoImpressao === "bar" || product.destinoImpressao === "copa") {
    score += hasDrinkInCart ? 8 : 30;
  }

  const normalizedCategory = (product.categoriaNome ?? "").toLowerCase();
  const normalizedName = product.nome.toLowerCase();

  for (const keyword of COMPLEMENTARY_KEYWORDS) {
    if (
      normalizedCategory.includes(keyword) ||
      normalizedName.includes(keyword)
    ) {
      score += 18;
      break;
    }
  }

  for (const tag of product.tagsCombinacao ?? []) {
    if (cartTags.has(tag.toLowerCase())) {
      score += 22;
    }
  }

  return score;
}

export function buildDeterministicUpsell(
  itensCarrinho: UpsellCartItem[],
  produtosDisponiveis: UpsellCatalogProduct[]
): EnrichedUpsellSuggestion[] {
  const cartProductIds = new Set(itensCarrinho.map((item) => item.produtoId));
  const cartTags = new Set(
    itensCarrinho.flatMap((item) =>
      (item.tagsCombinacao ?? []).map((t) => t.toLowerCase())
    )
  );

  const hasDrinkInCart = itensCarrinho.some((item) => {
    const name = item.nome.toLowerCase();
    return (
      name.includes("coca") ||
      name.includes("suco") ||
      name.includes("chopp") ||
      name.includes("cerveja") ||
      name.includes("água") ||
      name.includes("agua") ||
      name.includes("refri")
    );
  });

  const candidates = produtosDisponiveis
    .filter((product) => !cartProductIds.has(product.produtoId))
    .map((product) => ({
      product,
      score: scoreComplementaryProduct(product, cartTags, hasDrinkInCart),
    }))
    .sort((a, b) => b.score - a.score || a.product.preco - b.product.preco)
    .slice(0, 2);

  return candidates.map(({ product }) => ({
    produtoId: product.produtoId,
    nome: product.nome,
    preco: product.preco,
    imagemUrl: product.imagemUrl ?? null,
    mensagemPersuasiva: `Que tal adicionar ${product.nome} por apenas + R$ ${formatPricePtBr(
      product.preco
    )}?`,
    motivoCurto:
      product.destinoImpressao === "bar" || product.destinoImpressao === "copa"
        ? "Harmonização ideal"
        : "Mais pedido para acompanhar",
  }));
}

function buildUpsellPrompt(
  itensCarrinho: UpsellCartItem[],
  candidatos: UpsellCatalogProduct[]
): string {
  const carrinhoResumo = itensCarrinho
    .map((i) => `- ${i.quantidade}x ${i.nome} (R$ ${formatPricePtBr(i.preco)})`)
    .join("\n");

  const catalogoResumo = candidatos
    .map(
      (p) =>
        `- id="${p.produtoId}" | nome="${p.nome}" | preco=R$${formatPricePtBr(
          p.preco
        )} | categoria="${p.categoriaNome ?? "Geral"}" | setor="${
          p.destinoImpressao ?? "cozinha"
        }" | tags=[${(p.tagsCombinacao ?? []).join(",")}]`
    )
    .join("\n");

  return [
    "Carrinho atual do cliente:",
    carrinhoResumo,
    "",
    "Produtos disponíveis para sugerir (escolha NO MÁXIMO 2 ids desta lista exata):",
    catalogoResumo,
    "",
    'Responda APENAS JSON válido no formato: {"sugestoes":[{"produto_id":"...","mensagem_persuasiva":"...","motivo_curto":"..."}]}',
  ].join("\n");
}

export async function generateContextualUpsell(
  params: {
    itensCarrinho: UpsellCartItem[];
    produtosDisponiveis: UpsellCatalogProduct[];
  },
  routerOverrides?: Partial<
    Pick<
      StructuredRouterOptions,
      "totalTimeoutMs" | "geminiApiKey" | "groqApiKey" | "fetchFn"
    >
  >
): Promise<UpsellEngineResult> {
  const startedAt = Date.now();
  const cartProductIds = new Set(
    params.itensCarrinho.map((item) => item.produtoId)
  );
  const availableCandidates = params.produtosDisponiveis
    .filter((p) => !cartProductIds.has(p.produtoId))
    .slice(0, 25);

  if (availableCandidates.length === 0) {
    return {
      enabled: true,
      source: "deterministic",
      model: "local-rules-v1",
      latencyMs: Date.now() - startedAt,
      suggestions: [],
    };
  }

  const candidateMap = new Map(
    availableCandidates.map((item) => [item.produtoId, item])
  );

  const routerResult = await invokeStructuredMultiModel({
    systemInstruction:
      "Você é o Chef Sommelier IA do ComandaX. Sugira até 2 acompanhamentos, bebidas ou sobremesas que harmonizem com o carrinho atual. Escreva mensagens curtas, apetitosas e persuasivas em português do Brasil incluindo o preço (ex: 'Que tal adicionar uma Batata Rústica por apenas + R$ 14,90?'). Nunca invente produto_id fora da lista.",
    prompt: buildUpsellPrompt(params.itensCarrinho, availableCandidates),
    totalTimeoutMs: routerOverrides?.totalTimeoutMs ?? UPSELL_STRICT_TIMEOUT_MS,
    temperature: 0.3,
    maxTokens: 260,
    geminiApiKey: routerOverrides?.geminiApiKey,
    groqApiKey: routerOverrides?.groqApiKey,
    fetchFn: routerOverrides?.fetchFn,
  });

  if (routerResult) {
    const parsed = UpsellStructuredOutputSchema.safeParse(routerResult.rawJson);
    if (parsed.success) {
      const seenIds = new Set<string>();
      const validated: EnrichedUpsellSuggestion[] = [];

      for (const item of parsed.data.sugestoes) {
        if (seenIds.has(item.produto_id)) continue;
        const catalogProduct = candidateMap.get(item.produto_id);
        if (!catalogProduct) continue;

        seenIds.add(item.produto_id);
        validated.push({
          produtoId: catalogProduct.produtoId,
          nome: catalogProduct.nome,
          preco: catalogProduct.preco,
          imagemUrl: catalogProduct.imagemUrl ?? null,
          mensagemPersuasiva: item.mensagem_persuasiva,
          motivoCurto: item.motivo_curto,
        });
      }

      if (validated.length > 0) {
        return {
          enabled: true,
          source: routerResult.source,
          model: routerResult.model,
          latencyMs: Date.now() - startedAt,
          suggestions: validated.slice(0, 2),
        };
      }
    }
  }

  return {
    enabled: true,
    source: "deterministic",
    model: "local-rules-v1",
    latencyMs: Date.now() - startedAt,
    suggestions: buildDeterministicUpsell(
      params.itensCarrinho,
      availableCandidates
    ),
  };
}
