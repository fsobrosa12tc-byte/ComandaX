import { isMasterAccount } from "@/lib/auth/master";
import { hasPermission } from "@/lib/supabase/rbac";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { MeioPagamentoCaixa, RoleEquipe } from "@/types/database.types";
import type {
  AdminStaffContext,
  CardapioAdminBootstrapData,
  DashboardBootstrapData,
  DashboardPeriodKey,
  EquipePlanosBootstrapData,
  GrupoAdicionalAdmin,
  MeioPagamentoPoint,
  MesasAdminBootstrapData,
  VendaPorHoraPoint,
} from "./types";

const MEIO_LABEL: Record<MeioPagamentoCaixa, string> = {
  pix: "Pix",
  credito: "Crédito",
  debito: "Débito",
  dinheiro: "Dinheiro",
};

export async function getAdminStaffContext(
  allowedRoles: RoleEquipe[] = ["owner", "gerente"]
): Promise<AdminStaffContext | null> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return null;
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: vinculo } = await supabase
    .from("equipe_usuarios")
    .select("restaurante_id, role")
    .eq("user_id", user.id)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();

  const master = isMasterAccount(user.email);

  if (!master && (!vinculo || !hasPermission(vinculo.role, allowedRoles, user.email))) {
    return null;
  }

  let restauranteId = vinculo?.restaurante_id ?? null;

  if (!restauranteId && master) {
    const { data: firstRest } = await supabase
      .from("restaurantes")
      .select("id")
      .eq("ativo", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    restauranteId = firstRest?.id ?? null;
  }

  if (!restauranteId) return null;

  const { data: restaurante } = await supabase
    .from("restaurantes")
    .select(
      "id, nome, slug, logo_url, ativo, plano, limite_mesas, ia_upsell_ativa, multi_impressora_ativa"
    )
    .eq("id", restauranteId)
    .eq("ativo", true)
    .maybeSingle();

  if (!restaurante) return null;

  return {
    userId: user.id,
    restauranteId: restaurante.id,
    restauranteNome: restaurante.nome,
    restauranteSlug: restaurante.slug,
    restauranteLogoUrl: restaurante.logo_url,
    plano: master ? "enterprise" : restaurante.plano,
    limiteMesas: master ? 9999 : restaurante.limite_mesas,
    iaUpsellAtiva: master ? true : restaurante.ia_upsell_ativa,
    multiImpressoraAtiva: master ? true : restaurante.multi_impressora_ativa,
    role: master ? "owner" : (vinculo?.role ?? "owner"),
  };
}

function resolveDateRange(
  key: DashboardPeriodKey,
  fromParam?: string,
  toParam?: string
): { fromIso: string; toIso: string; dias: number; fromDate: string; toDate: string } {
  const now = new Date();
  const end =
    key === "custom" && toParam
      ? new Date(`${toParam}T23:59:59.999Z`)
      : now;

  let start: Date;
  if (key === "hoje") {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
  } else if (key === "7d") {
    start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (key === "custom" && fromParam) {
    start = new Date(`${fromParam}T00:00:00.000Z`);
  } else {
    start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }

  const diffDays = Math.max(
    1,
    Math.ceil((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000))
  );

  return {
    fromIso: start.toISOString(),
    toIso: end.toISOString(),
    dias: diffDays,
    fromDate: start.toISOString().slice(0, 10),
    toDate: end.toISOString().slice(0, 10),
  };
}

export async function loadDashboardData(params?: {
  period?: string;
  from?: string;
  to?: string;
}): Promise<DashboardBootstrapData | null> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return null;

  const periodKey: DashboardPeriodKey =
    params?.period === "hoje" ||
    params?.period === "7d" ||
    params?.period === "30d" ||
    params?.period === "custom"
      ? params.period
      : "30d";

  const range = resolveDateRange(periodKey, params?.from, params?.to);
  const supabase = await createServerSupabaseClient();

  const [mesasRes, sessoesRes, pedidosRes, itensRes, produtosRes] =
    await Promise.all([
      supabase
        .from("mesas")
        .select("id, numero_identificador, status")
        .eq("restaurante_id", staff.restauranteId),
      supabase
        .from("sessoes_mesa")
        .select(
          "id, mesa_id, aberta_em, encerrada_em, status, meio_pagamento_caixa, valor_total"
        )
        .eq("restaurante_id", staff.restauranteId)
        .gte("aberta_em", range.fromIso)
        .lte("aberta_em", range.toIso),
      supabase
        .from("pedidos")
        .select(
          "id, mesa_id, cliente_nome_opcional, status, observacao_geral, created_at"
        )
        .eq("restaurante_id", staff.restauranteId)
        .gte("created_at", range.fromIso)
        .lte("created_at", range.toIso)
        .order("created_at", { ascending: false }),
      supabase
        .from("pedido_itens")
        .select("pedido_id, produto_id, quantidade, subtotal, origem_ia_upsell")
        .eq("restaurante_id", staff.restauranteId)
        .gte("created_at", range.fromIso)
        .lte("created_at", range.toIso),
      supabase
        .from("produtos")
        .select("id, nome")
        .eq("restaurante_id", staff.restauranteId),
    ]);

  const mesas = mesasRes.data ?? [];
  const sessoes = sessoesRes.data ?? [];
  const pedidos = pedidosRes.data ?? [];
  const itens = itensRes.data ?? [];
  const mesaNumeroMap = new Map(
    mesas.map((m) => [m.id, m.numero_identificador])
  );
  const produtoNomeMap = new Map(
    (produtosRes.data ?? []).map((p) => [p.id, p.nome])
  );

  const mesasAtivasAgora = mesas.filter(
    (m) => m.status === "ocupada" || m.status === "fechamento_solicitado"
  ).length;

  const sessoesEncerradas = sessoes.filter((s) => s.status === "encerrada");
  const faturamentoSessoes = sessoesEncerradas.reduce(
    (acc, s) => acc + Number(s.valor_total),
    0
  );

  // Receita por pedido para horas e IA
  const pedidosValidos = pedidos.filter((p) => p.status !== "cancelado");
  const pedidosValidosSet = new Set(pedidosValidos.map((p) => p.id));
  const pedidoValorMap = new Map<string, number>();

  for (const item of itens) {
    if (!pedidosValidosSet.has(item.pedido_id)) continue;
    pedidoValorMap.set(
      item.pedido_id,
      (pedidoValorMap.get(item.pedido_id) ?? 0) + Number(item.subtotal)
    );
  }

  const faturamentoPedidos = [...pedidoValorMap.values()].reduce(
    (acc, v) => acc + v,
    0
  );
  const faturamentoBruto = Number(
    (faturamentoSessoes > 0 ? faturamentoSessoes : faturamentoPedidos).toFixed(2)
  );

  const ticketMedioMesa =
    sessoesEncerradas.length > 0
      ? Number((faturamentoBruto / sessoesEncerradas.length).toFixed(2))
      : pedidosValidos.length > 0
        ? Number((faturamentoBruto / pedidosValidos.length).toFixed(2))
        : 0;

  let somaMinutos = 0;
  let countDuracao = 0;
  for (const s of sessoesEncerradas) {
    if (s.encerrada_em) {
      const diff =
        (new Date(s.encerrada_em).getTime() - new Date(s.aberta_em).getTime()) /
        60000;
      if (diff > 0) {
        somaMinutos += diff;
        countDuracao += 1;
      }
    }
  }
  const tempoMedioGiroMinutos =
    countDuracao > 0 ? Number((somaMinutos / countDuracao).toFixed(1)) : 0;

  const pedidosComIaIds = new Set(
    itens.filter((i) => i.origem_ia_upsell).map((i) => i.pedido_id)
  );
  const pedidosComIa = pedidosValidos.filter((p) => pedidosComIaIds.has(p.id));
  const taxaConversaoIaPercent =
    pedidosValidos.length > 0
      ? Number(((pedidosComIa.length / pedidosValidos.length) * 100).toFixed(1))
      : 0;

  const receitaIncrementalIa = Number(
    itens
      .filter((i) => pedidosValidosSet.has(i.pedido_id) && i.origem_ia_upsell)
      .reduce((acc, i) => acc + Number(i.subtotal), 0)
      .toFixed(2)
  );

  // Vendas por hora em America/Sao_Paulo (11h..23h + horas com movimento)
  const saoPauloHourFormatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hour12: false,
  });
  const horasMap = new Map<number, { pedidos: number; receita: number }>();
  for (let h = 11; h <= 23; h++) {
    horasMap.set(h, { pedidos: 0, receita: 0 });
  }
  for (const pedido of pedidosValidos) {
    const parsedHour = Number(
      saoPauloHourFormatter.format(new Date(pedido.created_at))
    );
    const h = Number.isFinite(parsedHour) ? parsedHour % 24 : 0;
    const curr = horasMap.get(h) ?? { pedidos: 0, receita: 0 };
    curr.pedidos += 1;
    curr.receita += pedidoValorMap.get(pedido.id) ?? 0;
    horasMap.set(h, curr);
  }
  const vendasPorHora: VendaPorHoraPoint[] = [...horasMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([h, stats]) => ({
      hora: `${String(h).padStart(2, "0")}h`,
      pedidos: stats.pedidos,
      receita: Number(stats.receita.toFixed(2)),
    }));

  // Top 10 produtos
  const prodStats = new Map<string, { quantidade: number; receita: number }>();
  for (const item of itens) {
    if (!pedidosValidosSet.has(item.pedido_id)) continue;
    const curr = prodStats.get(item.produto_id) ?? { quantidade: 0, receita: 0 };
    curr.quantidade += item.quantidade;
    curr.receita += Number(item.subtotal);
    prodStats.set(item.produto_id, curr);
  }

  const topProdutos = [...prodStats.entries()]
    .sort((a, b) => b[1].quantidade - a[1].quantidade)
    .slice(0, 10)
    .map(([produtoId, stats]) => ({
      produtoId,
      nome: produtoNomeMap.get(produtoId) ?? "Produto",
      quantidade: stats.quantidade,
      receita: Number(stats.receita.toFixed(2)),
    }));

  // Meios de pagamento
  const meiosBase: Record<MeioPagamentoCaixa, { total: number; quantidade: number }> = {
    pix: { total: 0, quantidade: 0 },
    credito: { total: 0, quantidade: 0 },
    debito: { total: 0, quantidade: 0 },
    dinheiro: { total: 0, quantidade: 0 },
  };
  for (const s of sessoesEncerradas) {
    if (s.meio_pagamento_caixa) {
      meiosBase[s.meio_pagamento_caixa].total += Number(s.valor_total);
      meiosBase[s.meio_pagamento_caixa].quantidade += 1;
    }
  }
  const somaMeios = Object.values(meiosBase).reduce((acc, m) => acc + m.total, 0);
  const meiosPagamento: MeioPagamentoPoint[] = (
    Object.keys(meiosBase) as MeioPagamentoCaixa[]
  ).map((meio) => ({
    meio,
    label: MEIO_LABEL[meio],
    total: Number(meiosBase[meio].total.toFixed(2)),
    quantidade: meiosBase[meio].quantidade,
    percentual:
      somaMeios > 0
        ? Number(((meiosBase[meio].total / somaMeios) * 100).toFixed(1))
        : 0,
  }));

  // Auditoria de cancelamentos
  const cancelamentos = pedidos
    .filter((p) => p.status === "cancelado")
    .slice(0, 15)
    .map((p) => ({
      id: p.id,
      mesaNumero: mesaNumeroMap.get(p.mesa_id) ?? "—",
      clienteNome: p.cliente_nome_opcional,
      observacoes: p.observacao_geral,
      createdAt: p.created_at,
    }));

  return {
    staff,
    periodo: {
      key: periodKey,
      dias: range.dias,
      from: range.fromDate,
      to: range.toDate,
    },
    kpis: {
      faturamentoBruto,
      ticketMedioMesa,
      mesasAtivasAgora,
      tempoMedioGiroMinutos,
      taxaConversaoIaPercent,
      receitaIncrementalIa,
      totalPedidos: pedidosValidos.length,
      pedidosComIa: pedidosComIa.length,
    },
    vendasPorHora,
    topProdutos,
    meiosPagamento,
    cancelamentos,
  };
}

export async function loadCardapioAdminData(): Promise<CardapioAdminBootstrapData | null> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return null;

  const supabase = await createServerSupabaseClient();

  const [catRes, prodRes, grpRes, itemAddRes] = await Promise.all([
    supabase
      .from("categorias")
      .select("id, nome, descricao, ordem, ativa")
      .eq("restaurante_id", staff.restauranteId)
      .order("ordem", { ascending: true }),
    supabase
      .from("produtos")
      .select(
        "id, categoria_id, nome, descricao, preco, foto_url, disponivel, setor_impressao, tags_ia, ordem"
      )
      .eq("restaurante_id", staff.restauranteId)
      .order("ordem", { ascending: true }),
    supabase
      .from("grupos_adicionais")
      .select("id, nome, min_escolhas, max_escolhas")
      .eq("restaurante_id", staff.restauranteId)
      .order("created_at", { ascending: true }),
    supabase
      .from("itens_adicionais")
      .select("id, grupo_id, nome, preco_adicional, disponivel")
      .eq("restaurante_id", staff.restauranteId)
      .order("created_at", { ascending: true }),
  ]);

  const itensByGrupo = new Map<string, GrupoAdicionalAdmin["itens"]>();
  for (const item of itemAddRes.data ?? []) {
    const list = itensByGrupo.get(item.grupo_id) ?? [];
    list.push({
      id: item.id,
      nome: item.nome,
      preco_adicional: Number(item.preco_adicional),
      disponivel: item.disponivel,
    });
    itensByGrupo.set(item.grupo_id, list);
  }

  return {
    staff,
    categorias: catRes.data ?? [],
    produtos: (prodRes.data ?? []).map((p) => ({
      ...p,
      preco: Number(p.preco),
    })),
    gruposAdicionais: (grpRes.data ?? []).map((g) => ({
      ...g,
      itens: itensByGrupo.get(g.id) ?? [],
    })),
  };
}

export async function loadMesasAdminData(): Promise<MesasAdminBootstrapData | null> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return null;

  const supabase = await createServerSupabaseClient();
  const { data: mesas } = await supabase
    .from("mesas")
    .select("id, numero_identificador, qr_code_token, status, created_at")
    .eq("restaurante_id", staff.restauranteId)
    .order("numero_identificador", { ascending: true });

  return {
    staff,
    mesas: mesas ?? [],
  };
}

export async function loadEquipePlanosData(): Promise<EquipePlanosBootstrapData | null> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return null;

  const supabase = await createServerSupabaseClient();
  const [equipeRes, restauranteRes] = await Promise.all([
    supabase
      .from("equipe_usuarios")
      .select("id, user_id, nome, email, role, ativo, created_at")
      .eq("restaurante_id", staff.restauranteId)
      .order("created_at", { ascending: true }),
    supabase
      .from("restaurantes")
      .select("plano, assinatura_status, assinatura_renovacao_em")
      .eq("id", staff.restauranteId)
      .maybeSingle(),
  ]);

  return {
    staff,
    membros: equipeRes.data ?? [],
    assinaturaAtual: restauranteRes.data
      ? {
          plano: restauranteRes.data.plano,
          status: restauranteRes.data.assinatura_status,
          renovacaoEm: restauranteRes.data.assinatura_renovacao_em,
        }
      : null,
  };
}
