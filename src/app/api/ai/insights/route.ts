import { NextResponse } from "next/server";
import { isMasterAccount } from "@/lib/auth/master";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  InsightsRequestSchema,
  generateExecutiveInsights,
  type InsightsMetrics,
} from "@/services/ai";

async function collectTenantMetrics(
  restauranteId: string,
  periodoDias: number
): Promise<InsightsMetrics> {
  const supabase = await createServerSupabaseClient();
  const sinceIso = new Date(
    Date.now() - periodoDias * 24 * 60 * 60 * 1000
  ).toISOString();

  const [pedidosRes, itensRes, sessoesRes, produtosRes] = await Promise.all([
    supabase
      .from("pedidos")
      .select("id, status, created_at")
      .eq("restaurante_id", restauranteId)
      .neq("status", "cancelado")
      .gte("created_at", sinceIso),
    supabase
      .from("pedido_itens")
      .select("pedido_id, produto_id, quantidade, subtotal, origem_ia_upsell")
      .eq("restaurante_id", restauranteId)
      .gte("created_at", sinceIso),
    supabase
      .from("sessoes_mesa")
      .select("aberta_em, encerrada_em, valor_total")
      .eq("restaurante_id", restauranteId)
      .eq("status", "encerrada")
      .gte("aberta_em", sinceIso),
    supabase
      .from("produtos")
      .select("id, nome")
      .eq("restaurante_id", restauranteId),
  ]);

  const pedidos = pedidosRes.data ?? [];
  const itens = itensRes.data ?? [];
  const sessoes = sessoesRes.data ?? [];
  const produtoNomeMap = new Map(
    (produtosRes.data ?? []).map((p) => [p.id, p.nome])
  );

  // Horários de pico
  const porHora = new Map<number, number>();
  const pedidosComIaSet = new Set(
    itens.filter((i) => i.origem_ia_upsell).map((i) => i.pedido_id)
  );
  const pedidosComIaUpsell = pedidos.filter((p) =>
    pedidosComIaSet.has(p.id)
  ).length;

  const saoPauloHourFormatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hour12: false,
  });

  for (const pedido of pedidos) {
    const parsedHour = Number(
      saoPauloHourFormatter.format(new Date(pedido.created_at))
    );
    const hour = Number.isFinite(parsedHour) ? parsedHour % 24 : 0;
    porHora.set(hour, (porHora.get(hour) ?? 0) + 1);
  }

  const horariosPico = [...porHora.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([hour, totalPedidos]) => ({
      faixaHora: `${String(hour).padStart(2, "0")}h–${String(
        (hour + 1) % 24
      ).padStart(2, "0")}h`,
      totalPedidos,
    }));

  // Top itens
  const porProduto = new Map<
    string,
    { quantidadeVendida: number; receitaTotal: number }
  >();

  for (const item of itens) {
    const atual = porProduto.get(item.produto_id) ?? {
      quantidadeVendida: 0,
      receitaTotal: 0,
    };
    atual.quantidadeVendida += item.quantidade;
    atual.receitaTotal += Number(item.subtotal);
    porProduto.set(item.produto_id, atual);
  }

  const topItens = [...porProduto.entries()]
    .sort((a, b) => b[1].receitaTotal - a[1].receitaTotal)
    .slice(0, 5)
    .map(([produtoId, stats]) => ({
      nome: produtoNomeMap.get(produtoId) ?? "Produto",
      quantidadeVendida: stats.quantidadeVendida,
      receitaTotal: Number(stats.receitaTotal.toFixed(2)),
    }));

  // Tempo médio de mesa e ticket médio
  let somaMinutos = 0;
  let countDuracao = 0;
  let somaValorSessoes = 0;

  for (const sessao of sessoes) {
    somaValorSessoes += Number(sessao.valor_total);
    if (sessao.encerrada_em) {
      const diffMs =
        new Date(sessao.encerrada_em).getTime() -
        new Date(sessao.aberta_em).getTime();
      if (diffMs > 0) {
        somaMinutos += diffMs / 60000;
        countDuracao += 1;
      }
    }
  }

  const totalPedidos = pedidos.length;
  const taxaConversaoIaPercent =
    totalPedidos > 0
      ? Number(((pedidosComIaUpsell / totalPedidos) * 100).toFixed(1))
      : 0;

  return {
    periodoDias,
    horariosPico,
    topItens,
    totalPedidos,
    pedidosComIaUpsell,
    taxaConversaoIaPercent,
    tempoMedioMesaMinutos:
      countDuracao > 0 ? Number((somaMinutos / countDuracao).toFixed(1)) : 0,
    ticketMedioReais:
      sessoes.length > 0
        ? Number((somaValorSessoes / sessoes.length).toFixed(2))
        : 0,
  };
}

export async function POST(request: Request) {
  let rawBody: unknown = {};
  try {
    rawBody = await request.json();
  } catch {
    rawBody = {};
  }

  const parsed = InsightsRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { enabled: false, capsulas: [], error: "Parâmetros inválidos." },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { enabled: false, capsulas: [], error: "Não autenticado." },
      { status: 401 }
    );
  }

  const master = isMasterAccount(user.email);

  const { data: vinculo } = await supabase
    .from("equipe_usuarios")
    .select("restaurante_id, role")
    .eq("user_id", user.id)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();

  if (!master && (!vinculo || !["owner", "gerente"].includes(vinculo.role))) {
    return NextResponse.json(
      { enabled: false, capsulas: [], error: "Acesso restrito a gestão." },
      { status: 403 }
    );
  }

  let restauranteId = vinculo?.restaurante_id ?? null;
  if (!restauranteId && master) {
    const { data: firstRest } = await supabase
      .from("restaurantes")
      .select("id")
      .eq("ativo", true)
      .limit(1)
      .maybeSingle();
    restauranteId = firstRest?.id ?? null;
  }

  if (!restauranteId) {
    return NextResponse.json(
      { enabled: false, capsulas: [], error: "Restaurante não encontrado." },
      { status: 404 }
    );
  }

  const { data: restaurante } = await supabase
    .from("restaurantes")
    .select("id, ativo, plano, ia_upsell_ativa")
    .eq("id", restauranteId)
    .eq("ativo", true)
    .maybeSingle();

  if (!restaurante || (!master && !restaurante.ia_upsell_ativa)) {
    return NextResponse.json(
      {
        enabled: false,
        source: "disabled",
        capsulas: [],
      },
      { status: 200 }
    );
  }

  const metricas =
    parsed.data.metricas ??
    (await collectTenantMetrics(restaurante.id, parsed.data.periodoDias));

  const result = await generateExecutiveInsights(metricas);

  return NextResponse.json(
    {
      ...result,
      metricasResumo: metricas,
    },
    { status: 200 }
  );
}
