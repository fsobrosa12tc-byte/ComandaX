import { isMasterAccount } from "@/lib/auth/master";
import { hasPermission } from "@/lib/supabase/rbac";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { RoleEquipe } from "@/types/database.types";
import { computeDashboardKpis } from "./dashboard-kpis";
import type {
  AdminStaffContext,
  CardapioAdminBootstrapData,
  DashboardBootstrapData,
  EquipePlanosBootstrapData,
  GrupoAdicionalAdmin,
  MesasAdminBootstrapData,
} from "./types";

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

export async function loadDashboardData(params?: {
  period?: string;
  from?: string;
  to?: string;
}): Promise<DashboardBootstrapData | null> {
  const staff = await getAdminStaffContext(["owner", "gerente"]);
  if (!staff) return null;

  return computeDashboardKpis(staff, params);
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
