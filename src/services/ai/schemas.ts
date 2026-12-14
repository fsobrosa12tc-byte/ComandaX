import { z } from "zod";

export const UpsellCartItemSchema = z.object({
  produtoId: z.string().min(1),
  nome: z.string().min(1).max(120),
  preco: z.number().nonnegative(),
  quantidade: z.number().int().positive().default(1),
  tagsCombinacao: z.array(z.string()).optional().default([]),
});

export const UpsellCatalogProductSchema = z.object({
  produtoId: z.string().min(1),
  nome: z.string().min(1).max(120),
  descricao: z.string().max(240).nullable().optional(),
  preco: z.number().nonnegative(),
  categoriaNome: z.string().max(80).optional(),
  destinoImpressao: z.enum(["cozinha", "bar", "copa"]).optional(),
  tagsCombinacao: z.array(z.string()).optional().default([]),
  imagemUrl: z.string().nullable().optional(),
  vendasRecentes: z.number().int().nonnegative().optional().default(0),
});

export const UpsellRequestSchema = z.object({
  restauranteId: z.string().uuid(),
  itensCarrinho: z.array(UpsellCartItemSchema).min(1).max(30),
  produtosDisponiveis: z.array(UpsellCatalogProductSchema).max(60).optional().default([]),
});

export const UpsellSuggestionSchema = z.object({
  produto_id: z.string().min(1),
  mensagem_persuasiva: z.string().min(10).max(180),
  motivo_curto: z.string().min(3).max(60).optional(),
});

export const UpsellStructuredOutputSchema = z.object({
  sugestoes: z.array(UpsellSuggestionSchema).min(1).max(2),
});

export const EnrichedUpsellSuggestionSchema = z.object({
  produtoId: z.string().min(1),
  nome: z.string().min(1),
  preco: z.number().nonnegative(),
  imagemUrl: z.string().nullable(),
  mensagemPersuasiva: z.string().min(1),
  motivoCurto: z.string().optional(),
});

export const InsightsMetricsSchema = z.object({
  periodoDias: z.number().int().positive().default(30),
  horariosPico: z
    .array(
      z.object({
        faixaHora: z.string().min(1),
        totalPedidos: z.number().int().nonnegative(),
      })
    )
    .default([]),
  topItens: z
    .array(
      z.object({
        nome: z.string().min(1),
        quantidadeVendida: z.number().int().nonnegative(),
        receitaTotal: z.number().nonnegative(),
      })
    )
    .default([]),
  totalPedidos: z.number().int().nonnegative().default(0),
  pedidosComIaUpsell: z.number().int().nonnegative().default(0),
  taxaConversaoIaPercent: z.number().min(0).max(100).default(0),
  tempoMedioMesaMinutos: z.number().nonnegative().default(0),
  ticketMedioReais: z.number().nonnegative().default(0),
});

export const InsightsRequestSchema = z.object({
  restauranteId: z.string().uuid().optional(),
  periodoDias: z.number().int().min(1).max(90).optional().default(30),
  metricas: InsightsMetricsSchema.optional(),
});

export const InsightCapsuleSchema = z.object({
  titulo: z.string().min(4).max(70),
  diagnostico: z.string().min(12).max(240),
  acao_recomendada: z.string().min(10).max(180),
  impacto: z.enum(["alto", "medio", "baixo"]),
});

export const InsightsStructuredOutputSchema = z.object({
  capsulas: z.array(InsightCapsuleSchema).length(3),
});

export type UpsellCartItem = z.infer<typeof UpsellCartItemSchema>;
export type UpsellCatalogProduct = z.infer<typeof UpsellCatalogProductSchema>;
export type UpsellRequest = z.infer<typeof UpsellRequestSchema>;
export type EnrichedUpsellSuggestion = z.infer<
  typeof EnrichedUpsellSuggestionSchema
>;
export type InsightsMetrics = z.infer<typeof InsightsMetricsSchema>;
export type InsightCapsule = z.infer<typeof InsightCapsuleSchema>;
