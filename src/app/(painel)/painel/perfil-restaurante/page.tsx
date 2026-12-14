import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  PerfilRestauranteShell,
  type PerfilRestauranteDados,
} from "@/features/admin/components/PerfilRestauranteShell";
import { getDefaultRouteForRole, isMestre } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function PerfilRestauranteContent() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/painel/perfil-restaurante");
  }

  const admin = createAdminSupabaseClient();
  const { data: vinculo } = await admin
    .from("equipe_usuarios")
    .select("restaurante_id, role")
    .eq("user_id", user.id)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();

  if (!isMestre(user.email)) {
    redirect(getDefaultRouteForRole(vinculo?.role, user.email));
  }

  let restauranteId = vinculo?.restaurante_id ?? null;
  if (!restauranteId) {
    const { data: firstRest } = await admin
      .from("restaurantes")
      .select("id")
      .eq("ativo", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    restauranteId = firstRest?.id ?? null;
  }

  if (!restauranteId) {
    redirect("/onboarding");
  }

  const { data: restaurante } = await admin
    .from("restaurantes")
    .select("*")
    .eq("id", restauranteId)
    .maybeSingle();

  if (!restaurante) {
    redirect("/painel/dashboard");
  }

  const initialData: PerfilRestauranteDados = {
    id: restaurante.id,
    nome: restaurante.nome,
    slug: restaurante.slug,
    cnpj_cpf: restaurante.cnpj_cpf ?? null,
    telefone: restaurante.telefone ?? null,
    cep: restaurante.cep ?? null,
    endereco: restaurante.endereco ?? null,
    modo_operacao_cozinha: restaurante.modo_operacao_cozinha ?? "hibrido",
    formato_impressao_cozinha:
      restaurante.formato_impressao_cozinha ?? "80mm",
    plano: restaurante.plano,
    limite_mesas: restaurante.limite_mesas,
    ia_upsell_ativa: restaurante.ia_upsell_ativa,
    multi_impressora_ativa: restaurante.multi_impressora_ativa,
    assinatura_status: restaurante.assinatura_status,
  };

  return <PerfilRestauranteShell initialData={initialData} />;
}

export default function PainelPerfilRestaurantePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-16 w-80 animate-pulse rounded-xl bg-[#111827]" />
          <div className="h-96 animate-pulse rounded-2xl bg-[#111827]" />
        </div>
      }
    >
      <PerfilRestauranteContent />
    </Suspense>
  );
}
