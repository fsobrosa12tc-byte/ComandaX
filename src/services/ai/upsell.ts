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
  const carrinhoResumo = itensCarrinho.map((i) => ({
    produto_id: i.produtoId,
    nome: i.nome,
    quantidade: i.quantidade,
    preco: Number(i.preco.toFixed(2)),
  }));

  const catalogoJson = candidatos.map((p) => ({
    produto_id: p.produtoId,
    nome: p.nome,
    descricao: p.descricao ? p.descricao.slice(0, 120) : null,
    preco: Number(p.preco.toFixed(2)),
    categoria: p.categoriaNome ?? "Geral",
    setor: p.destinoImpressao ?? "cozinha",
    tags_combinacao: p.tagsCombinacao ?? [],
  }));

  return [
    "Carrinho atual do cliente (JSON):",
    JSON.stringify(carrinhoResumo),
    "",
    "Catálogo JSON oficial de produtos disponíveis para sugerir (escolha NO MÁXIMO 2 ids exatos desta lista):",
    JSON.stringify(catalogoJson),
    "",
    'Responda APENAS JSON válido no formato: {"sugestoes":[{"produto_id":"...","mensagem_persuasiva":"...","motivo_curto":"..."}]}',
  ].join("\n");
}

function sanitizeGroundedMessage(
  rawMessage: string,
  catalogProduct: UpsellCatalogProduct
): string {
  const expectedPrice = formatPricePtBr(catalogProduct.preco);
  const priceMatch = rawMessage.match(/R\$\s*([\d.,]+)/i);
  if (priceMatch) {
    const normalizedMentioned = priceMatch[1].replace(/\./g, "").replace(",", ".");
    const parsedMentioned = Number(normalizedMentioned);
    if (
      !Number.isFinite(parsedMentioned) ||
      Math.abs(parsedMentioned - catalogProduct.preco) > 0.05
    ) {
      return `Que tal adicionar ${catalogProduct.nome} por apenas + R$ ${expectedPrice}?`;
    }
  }
  return rawMessage;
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

  if (
    params.produtosDisponiveis.length < 2 ||
    availableCandidates.length === 0
  ) {
    return {
      enabled: true,
      source: "deterministic",
      model: "grounding-empty",
      latencyMs: Date.now() - startedAt,
      suggestions: [],
    };
  }

  const candidateMap = new Map(
    availableCandidates.map((item) => [item.produtoId, item])
  );

  const routerResult = await invokeStructuredMultiModel({
    systemInstruction:
      "Você é o Chef Sommelier IA do ComandaX. Sugira até 2 acompanhamentos, bebidas ou sobremesas que harmonizem com o carrinho atual. Você só pode recomendar produtos cujo `produto_id` e `nome` constem exatamente no catálogo JSON fornecido abaixo. É terminantemente proibido inventar produtos, combos ou preços inexistentes. Escreva mensagens curtas e apetitosas em português do Brasil usando exatamente o nome e o preço do catálogo JSON.",
    prompt: buildUpsellPrompt(params.itensCarrinho, availableCandidates),
    totalTimeoutMs: routerOverrides?.totalTimeoutMs ?? UPSELL_STRICT_TIMEOUT_MS,
    temperature: 0.25,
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
          preco: Number(catalogProduct.preco),
          imagemUrl: catalogProduct.imagemUrl ?? null,
          mensagemPersuasiva: sanitizeGroundedMessage(
            item.mensagem_persuasiva,
            catalogProduct
          ),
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
