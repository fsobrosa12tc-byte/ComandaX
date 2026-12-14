import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDeterministicInsights,
  generateExecutiveInsights,
} from "../insights.ts";
import { InsightsStructuredOutputSchema } from "../schemas.ts";
import {
  buildDeterministicUpsell,
  generateContextualUpsell,
} from "../upsell.ts";

const SAMPLE_CART = [
  {
    produtoId: "prod-burger-1",
    nome: "Smash Burger Duplo",
    preco: 34.9,
    quantidade: 1,
    tagsCombinacao: ["burger", "batata", "chopp"],
  },
];

const SAMPLE_CATALOG = [
  {
    produtoId: "prod-burger-1",
    nome: "Smash Burger Duplo",
    preco: 34.9,
    categoriaNome: "Hambúrgueres",
    destinoImpressao: "cozinha" as const,
    tagsCombinacao: ["burger"],
    imagemUrl: null,
    vendasRecentes: 40,
  },
  {
    produtoId: "prod-batata-1",
    nome: "Batata Rústica com Cheddar",
    preco: 14.9,
    categoriaNome: "Porções",
    destinoImpressao: "cozinha" as const,
    tagsCombinacao: ["batata", "burger"],
    imagemUrl: "https://example.com/batata.jpg",
    vendasRecentes: 35,
  },
  {
    produtoId: "prod-chopp-1",
    nome: "Chopp Pilsen 500ml",
    preco: 12.0,
    categoriaNome: "Bebidas",
    destinoImpressao: "bar" as const,
    tagsCombinacao: ["chopp", "burger"],
    imagemUrl: "https://example.com/chopp.jpg",
    vendasRecentes: 45,
  },
  {
    produtoId: "prod-pudim-1",
    nome: "Pudim Artesanal",
    preco: 11.5,
    categoriaNome: "Sobremesas",
    destinoImpressao: "copa" as const,
    tagsCombinacao: ["doce"],
    imagemUrl: null,
    vendasRecentes: 10,
  },
];

test("fallback Gemini -> Groq quando Gemini retorna HTTP 503", async () => {
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("generativelanguage.googleapis.com")) {
      return new Response("Service Unavailable", { status: 503 });
    }
    if (url.includes("api.groq.com")) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  sugestoes: [
                    {
                      produto_id: "prod-batata-1",
                      mensagem_persuasiva:
                        "Que tal adicionar uma Batata Rústica com Cheddar por apenas + R$ 14,90?",
                      motivo_curto: "Acompanhamento perfeito",
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const result = await generateContextualUpsell(
    { itensCarrinho: SAMPLE_CART, produtosDisponiveis: SAMPLE_CATALOG },
    {
      geminiApiKey: "fake-gemini",
      groqApiKey: "fake-groq",
      totalTimeoutMs: 1400,
      fetchFn: mockFetch,
    }
  );

  assert.equal(result.source, "groq");
  assert.equal(result.model, "llama-3.1-8b-instant");
  assert.equal(result.suggestions.length, 1);
  assert.equal(result.suggestions[0]?.produtoId, "prod-batata-1");
});

test("fallback Gemini -> Groq -> Determinístico Local quando ambas APIs falham", async () => {
  const failingFetch: typeof fetch = async () => {
    return new Response("Upstream Error", { status: 500 });
  };

  const result = await generateContextualUpsell(
    { itensCarrinho: SAMPLE_CART, produtosDisponiveis: SAMPLE_CATALOG },
    {
      geminiApiKey: "fake-gemini",
      groqApiKey: "fake-groq",
      totalTimeoutMs: 1400,
      fetchFn: failingFetch,
    }
  );

  assert.equal(result.source, "deterministic");
  assert.equal(result.suggestions.length, 2);
  assert.ok(
    result.suggestions.every((s) => s.produtoId !== "prod-burger-1"),
    "Não deve sugerir item que já está no carrinho"
  );
  assert.equal(result.suggestions[0]?.produtoId, "prod-chopp-1");
});

test("respeita timeout estrito de 1400ms e cai no fallback determinístico", async () => {
  const slowFetch: typeof fetch = async (_input, init) => {
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
  };

  const startedAt = Date.now();
  const result = await generateContextualUpsell(
    { itensCarrinho: SAMPLE_CART, produtosDisponiveis: SAMPLE_CATALOG },
    {
      geminiApiKey: "fake-gemini",
      groqApiKey: "fake-groq",
      totalTimeoutMs: 250,
      fetchFn: slowFetch,
    }
  );
  const elapsedMs = Date.now() - startedAt;

  assert.equal(result.source, "deterministic");
  assert.equal(result.suggestions.length, 2);
  assert.ok(elapsedMs < 600, `Esperado < 600ms, levou ${elapsedMs}ms`);
});

test("descarta produto_id alucinado pelo LLM e aciona fallback determinístico", async () => {
  const hallucinatingFetch: typeof fetch = async () => {
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    sugestoes: [
                      {
                        produto_id: "prod-inexistente-999",
                        mensagem_persuasiva:
                          "Adicione um item fantasma por apenas + R$ 9,90!",
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const result = await generateContextualUpsell(
    { itensCarrinho: SAMPLE_CART, produtosDisponiveis: SAMPLE_CATALOG },
    {
      geminiApiKey: "fake-gemini",
      groqApiKey: "fake-groq",
      totalTimeoutMs: 1400,
      fetchFn: hallucinatingFetch,
    }
  );

  assert.equal(result.source, "deterministic");
  assert.ok(
    result.suggestions.every((s) =>
      SAMPLE_CATALOG.some((c) => c.produtoId === s.produtoId)
    )
  );
});

test("buildDeterministicUpsell nunca sugere itens já no carrinho", () => {
  const suggestions = buildDeterministicUpsell(SAMPLE_CART, SAMPLE_CATALOG);
  assert.equal(suggestions.length, 2);
  assert.ok(suggestions.every((s) => s.produtoId !== "prod-burger-1"));
});

test("generateExecutiveInsights gera exatamente 3 cápsulas válidas no fallback determinístico", async () => {
  const metricas = {
    periodoDias: 30,
    horariosPico: [{ faixaHora: "20h–21h", totalPedidos: 142 }],
    topItens: [
      {
        nome: "Smash Burger Duplo",
        quantidadeVendida: 210,
        receitaTotal: 7329,
      },
    ],
    totalPedidos: 400,
    pedidosComIaUpsell: 88,
    taxaConversaoIaPercent: 22.0,
    tempoMedioMesaMinutos: 47,
    ticketMedioReais: 94.5,
  };

  const deterministic = buildDeterministicInsights(metricas);
  const parsedDeterministic = InsightsStructuredOutputSchema.safeParse({
    capsulas: deterministic,
  });
  assert.equal(parsedDeterministic.success, true);

  const result = await generateExecutiveInsights(metricas, {
    geminiApiKey: "",
    groqApiKey: "",
  });

  assert.equal(result.source, "deterministic");
  assert.equal(result.capsulas.length, 3);
});

test("retorna [] quando restaurante tem menos de 2 produtos disponíveis ou nenhum fora do carrinho", async () => {
  const onlyOne = await generateContextualUpsell({
    itensCarrinho: SAMPLE_CART,
    produtosDisponiveis: [SAMPLE_CATALOG[0]!],
  });
  assert.equal(onlyOne.suggestions.length, 0);

  const onlySameAsCart = await generateContextualUpsell({
    itensCarrinho: SAMPLE_CART,
    produtosDisponiveis: [SAMPLE_CATALOG[0]!],
  });
  assert.equal(onlySameAsCart.suggestions.length, 0);
});

test("sobrescreve preço e nome alucinados com os dados oficiais do catálogo", async () => {
  const wrongPriceFetch: typeof fetch = async () => {
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    sugestoes: [
                      {
                        produto_id: "prod-chopp-1",
                        mensagem_persuasiva:
                          "Leve Chopp Inventado por apenas + R$ 1,99!",
                        motivo_curto: "Combina muito",
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const result = await generateContextualUpsell(
    { itensCarrinho: SAMPLE_CART, produtosDisponiveis: SAMPLE_CATALOG },
    {
      geminiApiKey: "fake-gemini",
      groqApiKey: "fake-groq",
      totalTimeoutMs: 1400,
      fetchFn: wrongPriceFetch,
    }
  );

  assert.equal(result.suggestions.length, 1);
  assert.equal(result.suggestions[0]?.nome, "Chopp Pilsen 500ml");
  assert.equal(result.suggestions[0]?.preco, 12.0);
  assert.ok(result.suggestions[0]?.mensagemPersuasiva.includes("12,00"));
});
