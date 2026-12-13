import {
  invokeStructuredMultiModel,
  type ModelSource,
  type StructuredRouterOptions,
} from "./router.ts";
import {
  InsightsStructuredOutputSchema,
  type InsightCapsule,
  type InsightsMetrics,
} from "./schemas.ts";

export interface ExecutiveInsightsResult {
  enabled: true;
  source: ModelSource;
  model: string;
  latencyMs: number;
  capsulas: InsightCapsule[];
}

export function buildDeterministicInsights(
  metricas: InsightsMetrics
): InsightCapsule[] {
  const pico = metricas.horariosPico[0];
  const topItem = metricas.topItens[0];

  const capsulaPico: InsightCapsule = pico
    ? {
        titulo: `Pico de demanda às ${pico.faixaHora}`,
        diagnostico: `O horário de ${pico.faixaHora} concentrou ${pico.totalPedidos} pedidos nos últimos ${metricas.periodoDias} dias, exigindo maior agilidade no salão e na cozinha.`,
        acao_recomendada:
          "Antecipe o pré-preparo de porções líderes e reforce a escala da cozinha 30 minutos antes desse pico.",
        impacto: "alto",
      }
    : {
        titulo: "Mapeamento de horários de pico",
        diagnostico: `Ainda há baixo volume consolidado nos últimos ${metricas.periodoDias} dias para isolar uma faixa crítica de pico.`,
        acao_recomendada:
          "Incentive o uso do QR Code nas mesas durante o almoço e jantar para enriquecer a telemetria operacional.",
        impacto: "medio",
      };

  const capsulaConversaoIa: InsightCapsule =
    metricas.taxaConversaoIaPercent >= 18
      ? {
          titulo: `IA acima da meta (${metricas.taxaConversaoIaPercent.toFixed(1)}%)`,
          diagnostico: `${metricas.pedidosComIaUpsell} de ${metricas.totalPedidos} pedidos converteram sugestões do Chef IA, superando a meta de 18% de conversão.`,
          acao_recomendada:
            "Expanda as tags de harmonização em bebidas premium e sobremesas de maior margem para ampliar o ticket médio.",
          impacto: "alto",
        }
      : {
          titulo: `Oportunidade no Upsell IA (${metricas.taxaConversaoIaPercent.toFixed(1)}%)`,
          diagnostico: `A conversão atual do Chef IA está abaixo da meta de 18% (${metricas.pedidosComIaUpsell} conversões em ${metricas.totalPedidos} pedidos).`,
          acao_recomendada:
            "Adicione fotos nítidas e tags de combinação nas bebidas e porções de entrada para aumentar a aceitação em 1 clique.",
          impacto: "alto",
        };

  const capsulaGiro: InsightCapsule = topItem
    ? {
        titulo: `Líder de giro: ${topItem.nome}`,
        diagnostico: `"${topItem.nome}" somou ${topItem.quantidadeVendida} unidades vendidas (R$ ${topItem.receitaTotal
          .toFixed(2)
          .replace(".", ",")}), enquanto o tempo médio de mesa está em ${Math.round(
          metricas.tempoMedioMesaMinutos
        )} min.`,
        acao_recomendada:
          "Destaque esse item no topo da categoria e associe acompanhamentos de alta margem para elevar o ticket médio.",
        impacto: "medio",
      }
    : {
        titulo: "Otimização de giro de salão",
        diagnostico: `O tempo médio de permanência por mesa está em ${Math.round(
          metricas.tempoMedioMesaMinutos
        )} minutos com ticket médio de R$ ${metricas.ticketMedioReais
          .toFixed(2)
          .replace(".", ",")}.`,
        acao_recomendada:
          "Use o pré-fechamento digital no celular do cliente para reduzir filas no caixa e acelerar a rotação de mesas.",
        impacto: "medio",
      };

  return [capsulaPico, capsulaConversaoIa, capsulaGiro];
}

export async function generateExecutiveInsights(
  metricas: InsightsMetrics,
  routerOverrides?: Partial<
    Pick<
      StructuredRouterOptions,
      "totalTimeoutMs" | "geminiApiKey" | "groqApiKey" | "fetchFn"
    >
  >
): Promise<ExecutiveInsightsResult> {
  const startedAt = Date.now();

  const routerResult = await invokeStructuredMultiModel({
    systemInstruction:
      "Você é o Analista Executivo de IA do ComandaX para donos e gerentes de restaurantes. Gere EXATAMENTE 3 cápsulas curtas, objetivas e acionáveis em português do Brasil analisando horários de pico, itens de maior giro/margem, conversão do Upsell IA (meta > 18%) e tempo médio de mesa.",
    prompt: [
      "Métricas reais do restaurante:",
      JSON.stringify(metricas),
      "",
      'Responda APENAS JSON válido no formato: {"capsulas":[{"titulo":"...","diagnostico":"...","acao_recomendada":"...","impacto":"alto|medio|baixo"}]} com exatamente 3 itens.',
    ].join("\n"),
    totalTimeoutMs: routerOverrides?.totalTimeoutMs ?? 4500,
    temperature: 0.3,
    maxTokens: 550,
    geminiApiKey: routerOverrides?.geminiApiKey,
    groqApiKey: routerOverrides?.groqApiKey,
    fetchFn: routerOverrides?.fetchFn,
  });

  if (routerResult) {
    const parsed = InsightsStructuredOutputSchema.safeParse(
      routerResult.rawJson
    );
    if (parsed.success) {
      return {
        enabled: true,
        source: routerResult.source,
        model: routerResult.model,
        latencyMs: Date.now() - startedAt,
        capsulas: parsed.data.capsulas,
      };
    }
  }

  return {
    enabled: true,
    source: "deterministic",
    model: "local-analytics-v1",
    latencyMs: Date.now() - startedAt,
    capsulas: buildDeterministicInsights(metricas),
  };
}
