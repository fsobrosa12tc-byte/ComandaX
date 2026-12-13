import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  UPSELL_STRICT_TIMEOUT_MS,
  UpsellRequestSchema,
  generateContextualUpsell,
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

  const { restauranteId, itensCarrinho, produtosDisponiveis } = parsed.data;

  // Trava de Plano SaaS (Monetização): verifica se ia_upsell_ativa === true no tenant
  try {
    const supabase = await createServerSupabaseClient();
    const { data: restaurante, error } = await supabase
      .from("restaurantes")
      .select("id, ativo, plano, ia_upsell_ativa")
      .eq("id", restauranteId)
      .eq("ativo", true)
      .maybeSingle();

    if (error || !restaurante || !restaurante.ia_upsell_ativa) {
      // Plano Start ou IA inativa: ocultação silenciosa sem erro ao cliente
      return NextResponse.json(
        {
          enabled: false,
          source: "disabled",
          suggestions: [],
        },
        { status: 200 }
      );
    }
  } catch {
    // Em caso de falha de consulta de plano, degrada silenciosamente
    return NextResponse.json(
      {
        enabled: false,
        source: "disabled",
        suggestions: [],
      },
      { status: 200 }
    );
  }

  const result = await generateContextualUpsell(
    {
      itensCarrinho,
      produtosDisponiveis,
    },
    { totalTimeoutMs: UPSELL_STRICT_TIMEOUT_MS }
  );

  return NextResponse.json(result, { status: 200 });
}
