import { NextResponse } from "next/server";
import { z } from "zod";
import { generateRestaurantSlug, onlyDigits } from "@/features/onboarding/masks";
import { isMasterAccount } from "@/lib/auth/master";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const OnboardingPayloadSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome do restaurante.").max(120),
  cnpj_cpf: z
    .string()
    .trim()
    .refine(
      (val) => {
        const len = onlyDigits(val).length;
        return len === 11 || len === 14;
      },
      { message: "CPF deve ter 11 dígitos ou CNPJ deve ter 14 dígitos." }
    ),
  telefone: z
    .string()
    .trim()
    .refine(
      (val) => {
        const len = onlyDigits(val).length;
        return len >= 10 && len <= 11;
      },
      { message: "Telefone/WhatsApp inválido." }
    ),
  cep: z
    .string()
    .trim()
    .refine((val) => onlyDigits(val).length === 8, {
      message: "CEP deve ter 8 dígitos.",
    }),
  endereco: z
    .string()
    .trim()
    .min(5, "Informe o endereço completo.")
    .max(250),
});

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return NextResponse.json(
      { ok: false, error: "Sessão não autenticada." },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Payload JSON inválido." },
      { status: 400 }
    );
  }

  const parsed = OnboardingPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error:
          parsed.error.issues[0]?.message ??
          "Verifique os dados informados no formulário.",
      },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const isMaster = isMasterAccount(user.email);

  // Gera slug único amigável
  const baseSlug = generateRestaurantSlug(parsed.data.nome);
  let finalSlug = baseSlug;

  const { data: slugTaken } = await admin
    .from("restaurantes")
    .select("id")
    .eq("slug", finalSlug)
    .maybeSingle();

  if (slugTaken) {
    finalSlug = `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  const planoConfig = isMaster
    ? {
        plano: "enterprise" as const,
        limite_mesas: 9999,
        ia_upsell_ativa: true,
        multi_impressora_ativa: true,
        assinatura_status: "ativa",
        valor_mensal: 249.9,
        status_assinatura: "ativa" as const,
      }
    : {
        plano: "start" as const,
        limite_mesas: 15,
        ia_upsell_ativa: false,
        multi_impressora_ativa: false,
        assinatura_status: "trial",
        valor_mensal: 99.9,
        status_assinatura: "trial" as const,
      };

  const fullInsertPayload = {
    nome: parsed.data.nome,
    slug: finalSlug,
    cnpj_cpf: parsed.data.cnpj_cpf,
    telefone: parsed.data.telefone,
    cep: parsed.data.cep,
    endereco: parsed.data.endereco,
    plano: planoConfig.plano,
    limite_mesas: planoConfig.limite_mesas,
    ia_upsell_ativa: planoConfig.ia_upsell_ativa,
    multi_impressora_ativa: planoConfig.multi_impressora_ativa,
    assinatura_status: planoConfig.assinatura_status,
    ativo: true,
  };

  let restauranteId: string | null = null;

  const { data: createdRest, error: restErr } = await admin
    .from("restaurantes")
    .insert(fullInsertPayload)
    .select("id")
    .single();

  if (restErr || !createdRest) {
    // Fallback resiliente caso a migration 002 (endereco/cep/assinatura_status) ainda não tenha sido aplicada
    const { data: fallbackRest, error: fallbackErr } = await admin
      .from("restaurantes")
      .insert({
        nome: parsed.data.nome,
        slug: finalSlug,
        plano: planoConfig.plano,
        limite_mesas: planoConfig.limite_mesas,
        ia_upsell_ativa: planoConfig.ia_upsell_ativa,
        multi_impressora_ativa: planoConfig.multi_impressora_ativa,
        ativo: true,
      })
      .select("id")
      .single();

    if (fallbackErr || !fallbackRest) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Erro ao criar restaurante. Execute a migration 002_restaurante_endereco_cep.sql no Supabase.",
        },
        { status: 500 }
      );
    }
    restauranteId = fallbackRest.id;
  } else {
    restauranteId = createdRest.id;
  }

  // Registra assinatura inicial correspondente
  await admin.from("assinaturas").insert({
    restaurante_id: restauranteId,
    plano: planoConfig.plano,
    valor_mensal: planoConfig.valor_mensal,
    status: planoConfig.status_assinatura,
  });

  // Vincula o usuário logado como owner em equipe_usuarios
  const metadata = user.user_metadata as
    | { full_name?: string; name?: string }
    | undefined;
  const ownerName =
    metadata?.full_name?.trim() ||
    metadata?.name?.trim() ||
    parsed.data.nome;

  const { error: equipeErr } = await admin.from("equipe_usuarios").insert({
    restaurante_id: restauranteId,
    user_id: user.id,
    nome: ownerName,
    email: user.email,
    role: "owner",
    ativo: true,
  });

  if (equipeErr) {
    return NextResponse.json(
      {
        ok: false,
        error: "Restaurante criado, mas houve erro ao vincular o proprietário.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      restauranteId,
      slug: finalSlug,
      plano: planoConfig.plano,
      redirectTo: "/painel/dashboard",
    },
    { status: 201 }
  );
}
