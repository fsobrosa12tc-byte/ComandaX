import { revalidatePath } from "next/cache";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import {
  generateRestaurantSlug,
  maskCep,
  maskCpfCnpj,
  maskTelefoneBr,
  onlyDigits,
} from "@/features/onboarding/masks";
import { isMestre } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const PerfilRestauranteUpdateSchema = z.object({
  restauranteId: z.string().uuid().optional(),
  nome: z.string().trim().min(2, "Nome deve ter ao menos 2 caracteres").max(120),
  slug: z.string().trim().min(2, "Slug inválido").max(60),
  cnpj_cpf: z.string().trim().max(30).nullable().optional(),
  telefone: z.string().trim().max(30).nullable().optional(),
  cep: z.string().trim().max(20).nullable().optional(),
  endereco: z.string().trim().max(240).nullable().optional(),
  modo_operacao_cozinha: z.enum(["kanban", "impressao", "hibrido"]),
  formato_impressao_cozinha: z.enum(["80mm", "58mm", "a4"]),
  plano: z.enum(["start", "pro", "enterprise"]),
  limite_mesas: z.number().int().min(1).max(99999),
  ia_upsell_ativa: z.boolean(),
  multi_impressora_ativa: z.boolean(),
  assinatura_status: z.enum(["trial", "ativa", "inadimplente", "cancelada"]),
});

async function resolveMasterTargetRestauranteId(
  userId: string,
  explicitId?: string
): Promise<string | null> {
  const admin = createAdminSupabaseClient();

  if (explicitId) {
    const { data } = await admin
      .from("restaurantes")
      .select("id")
      .eq("id", explicitId)
      .maybeSingle();
    if (data?.id) return data.id;
  }

  const { data: vinculo } = await admin
    .from("equipe_usuarios")
    .select("restaurante_id")
    .eq("user_id", userId)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();

  if (vinculo?.restaurante_id) return vinculo.restaurante_id;

  const { data: firstRest } = await admin
    .from("restaurantes")
    .select("id")
    .eq("ativo", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return firstRest?.id ?? null;
}

export async function GET() {
  await connection();
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Sessão não autenticada." },
        { status: 401 }
      );
    }

    if (!isMestre(user.email)) {
      return NextResponse.json(
        { ok: false, error: "Acesso exclusivo da Conta Mestre." },
        { status: 403 }
      );
    }

    const restauranteId = await resolveMasterTargetRestauranteId(user.id);
    if (!restauranteId) {
      return NextResponse.json(
        { ok: false, error: "Nenhum restaurante ativo encontrado." },
        { status: 404 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from("restaurantes")
      .select("*")
      .eq("id", restauranteId)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { ok: false, error: "Restaurante não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { ok: true, data },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
      }
    );
  } catch (error) {
    console.error("[API /api/admin/perfil-restaurante GET ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao consultar perfil do restaurante." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Sessão não autenticada." },
        { status: 401 }
      );
    }

    if (!isMestre(user.email)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Acesso negado: somente a Conta Mestre pode editar o perfil completo do restaurante.",
        },
        { status: 403 }
      );
    }

    const rawBody = await request.json();
    const parsed = PerfilRestauranteUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ??
            "Dados inválidos para atualizar o perfil.",
        },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const targetId = await resolveMasterTargetRestauranteId(
      user.id,
      payload.restauranteId
    );
    if (!targetId) {
      return NextResponse.json(
        { ok: false, error: "Restaurante não encontrado." },
        { status: 404 }
      );
    }

    const normalizedSlug = generateRestaurantSlug(payload.slug);
    const cpfCnpjDigits = onlyDigits(payload.cnpj_cpf ?? "");
    if (
      cpfCnpjDigits.length > 0 &&
      cpfCnpjDigits.length !== 11 &&
      cpfCnpjDigits.length !== 14
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "CPF/CNPJ inválido: informe 11 dígitos (CPF) ou 14 dígitos (CNPJ).",
        },
        { status: 400 }
      );
    }

    const telDigits = onlyDigits(payload.telefone ?? "");
    if (
      telDigits.length > 0 &&
      (telDigits.length < 10 || telDigits.length > 11)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Telefone inválido: informe DDD + número (10 ou 11 dígitos).",
        },
        { status: 400 }
      );
    }

    const cepDigits = onlyDigits(payload.cep ?? "");
    if (cepDigits.length > 0 && cepDigits.length !== 8) {
      return NextResponse.json(
        { ok: false, error: "CEP inválido: informe exatamente 8 dígitos." },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();

    const { data: slugConflict } = await admin
      .from("restaurantes")
      .select("id")
      .eq("slug", normalizedSlug)
      .neq("id", targetId)
      .limit(1)
      .maybeSingle();

    if (slugConflict) {
      return NextResponse.json(
        {
          ok: false,
          error: `O slug "${normalizedSlug}" já está em uso por outro restaurante.`,
        },
        { status: 409 }
      );
    }

    const formattedDoc =
      cpfCnpjDigits.length > 0 ? maskCpfCnpj(cpfCnpjDigits) : null;
    const formattedTel =
      telDigits.length > 0 ? maskTelefoneBr(telDigits) : null;
    const formattedCep = cepDigits.length > 0 ? maskCep(cepDigits) : null;
    const enderecoClean = payload.endereco?.trim() || null;

    const fullUpdate = {
      nome: payload.nome.trim(),
      slug: normalizedSlug,
      cnpj_cpf: formattedDoc,
      telefone: formattedTel,
      cep: formattedCep,
      endereco: enderecoClean,
      modo_operacao_cozinha: payload.modo_operacao_cozinha,
      formato_impressao_cozinha: payload.formato_impressao_cozinha,
      plano: payload.plano,
      limite_mesas: payload.limite_mesas,
      ia_upsell_ativa: payload.ia_upsell_ativa,
      multi_impressora_ativa: payload.multi_impressora_ativa,
      assinatura_status: payload.assinatura_status,
    };

    const updateRes = await admin
      .from("restaurantes")
      .update(fullUpdate)
      .eq("id", targetId)
      .select("*")
      .single();

    if (updateRes.error) {
      // Fallback caso colunas de migrations opcionais (002/003) não existam ainda
      const fallbackRes = await admin
        .from("restaurantes")
        .update({
          nome: payload.nome.trim(),
          slug: normalizedSlug,
          cnpj_cpf: formattedDoc,
          telefone: formattedTel,
          plano: payload.plano,
          limite_mesas: payload.limite_mesas,
          ia_upsell_ativa: payload.ia_upsell_ativa,
          multi_impressora_ativa: payload.multi_impressora_ativa,
          assinatura_status: payload.assinatura_status,
        })
        .eq("id", targetId)
        .select("*")
        .single();

      if (fallbackRes.error || !fallbackRes.data) {
        console.error(
          "[PERFIL RESTAURANTE PUT ERROR]",
          updateRes.error,
          fallbackRes.error
        );
        return NextResponse.json(
          {
            ok: false,
            error: `Erro ao salvar alterações: ${
              fallbackRes.error?.message ?? updateRes.error.message
            }`,
          },
          { status: 500 }
        );
      }

      revalidatePath("/painel");
      revalidatePath("/painel/dashboard");
      revalidatePath("/painel/cozinha");
      revalidatePath("/painel/admin/mesas");
      revalidatePath("/painel/perfil-restaurante");

      return NextResponse.json(
        { ok: true, data: fallbackRes.data },
        { status: 200 }
      );
    }

    revalidatePath("/painel");
    revalidatePath("/painel/dashboard");
    revalidatePath("/painel/cozinha");
    revalidatePath("/painel/admin/mesas");
    revalidatePath("/painel/perfil-restaurante");

    return NextResponse.json(
      { ok: true, data: updateRes.data },
      { status: 200 }
    );
  } catch (error) {
    console.error("[API /api/admin/perfil-restaurante PUT ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao atualizar perfil do restaurante." },
      { status: 500 }
    );
  }
}
