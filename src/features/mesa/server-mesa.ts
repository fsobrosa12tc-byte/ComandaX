import "server-only";

import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { MesaPublica, SessaoMesaPublica } from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface MesaLookupParams {
  mesaId?: string | null;
  qrToken?: string | null;
  restauranteId?: string | null;
  slug?: string | null;
}

interface MesaResolvida extends MesaPublica {
  ativa: boolean;
}

function normalizeText(value: string | null | undefined): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
}

export async function resolverMesaAtiva(
  params: MesaLookupParams
): Promise<MesaResolvida | null> {
  const admin = createAdminSupabaseClient();

  const mesaId = normalizeText(params.mesaId);
  const qrToken = normalizeText(params.qrToken);
  const restauranteIdParam = normalizeText(params.restauranteId);
  const slugParam = normalizeText(params.slug).toLowerCase();

  let targetRestauranteId: string | null = null;

  if (restauranteIdParam && UUID_REGEX.test(restauranteIdParam)) {
    const { data: rest } = await admin
      .from("restaurantes")
      .select("id")
      .eq("id", restauranteIdParam)
      .eq("ativo", true)
      .maybeSingle();
    if (rest?.id) {
      targetRestauranteId = rest.id;
    }
  }

  if (!targetRestauranteId && slugParam) {
    const { data: rest } = await admin
      .from("restaurantes")
      .select("id")
      .eq("slug", slugParam)
      .eq("ativo", true)
      .maybeSingle();
    if (rest?.id) {
      targetRestauranteId = rest.id;
    }
  }

  const selectCols =
    "id, restaurante_id, numero_identificador, qr_code_token, status, sessao_atual_id, ativa";

  if (mesaId && UUID_REGEX.test(mesaId)) {
    let query = admin
      .from("mesas")
      .select(selectCols)
      .eq("id", mesaId)
      .eq("ativa", true);

    if (targetRestauranteId) {
      query = query.eq("restaurante_id", targetRestauranteId);
    }

    const { data: byId } = await query.maybeSingle();
    if (byId) {
      return byId;
    }
  }

  if (qrToken) {
    let query = admin
      .from("mesas")
      .select(selectCols)
      .eq("qr_code_token", qrToken)
      .eq("ativa", true);

    if (targetRestauranteId) {
      query = query.eq("restaurante_id", targetRestauranteId);
    }

    const { data: byToken } = await query.maybeSingle();
    if (byToken) {
      return byToken;
    }

    if (UUID_REGEX.test(qrToken)) {
      let fallbackQuery = admin
        .from("mesas")
        .select(selectCols)
        .eq("id", qrToken)
        .eq("ativa", true);

      if (targetRestauranteId) {
        fallbackQuery = fallbackQuery.eq("restaurante_id", targetRestauranteId);
      }

      const { data: byTokenAsId } = await fallbackQuery.maybeSingle();
      if (byTokenAsId) {
        return byTokenAsId;
      }
    }
  }

  return null;
}

export async function solicitarAberturaMesaCore(
  params: MesaLookupParams
): Promise<
  | {
      ok: true;
      data: {
        chamadoId: string | null;
        mesaStatus: MesaPublica["status"];
        sessaoAtualId: string | null;
      };
    }
  | { ok: false; statusCode: number; error: string }
> {
  const mesa = await resolverMesaAtiva(params);

  if (!mesa) {
    return {
      ok: false,
      statusCode: 404,
      error: "Mesa não encontrada para este restaurante.",
    };
  }

  if (mesa.status === "ocupada" && mesa.sessao_atual_id) {
    return {
      ok: true,
      data: {
        chamadoId: null,
        mesaStatus: "ocupada",
        sessaoAtualId: mesa.sessao_atual_id,
      },
    };
  }

  const admin = createAdminSupabaseClient();

  const { data: existente } = await admin
    .from("chamados_garcom")
    .select("id")
    .eq("mesa_id", mesa.id)
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("tipo", "abertura_mesa")
    .eq("status", "pendente")
    .limit(1)
    .maybeSingle();

  let chamadoId = existente?.id ?? null;

  if (!chamadoId) {
    const { data: chamado, error: insertError } = await admin
      .from("chamados_garcom")
      .insert({
        restaurante_id: mesa.restaurante_id,
        mesa_id: mesa.id,
        sessao_mesa_id: null,
        tipo: "abertura_mesa",
        status: "pendente",
      })
      .select("id")
      .single();

    if (insertError || !chamado) {
      console.error("[SOLICITAR ABERTURA MESA ERROR]", insertError);
      return {
        ok: false,
        statusCode: 500,
        error: "Não foi possível solicitar abertura agora. Tente novamente.",
      };
    }
    chamadoId = chamado.id;
  }

  if (mesa.status === "livre") {
    const { error: updateError } = await admin
      .from("mesas")
      .update({ status: "aguardando_abertura" })
      .eq("id", mesa.id)
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("status", "livre");

    if (updateError) {
      console.error("[SOLICITAR ABERTURA MESA UPDATE ERROR]", updateError);
    }
  }

  return {
    ok: true,
    data: {
      chamadoId,
      mesaStatus:
        mesa.status === "livre" ? "aguardando_abertura" : mesa.status,
      sessaoAtualId: mesa.sessao_atual_id,
    },
  };
}

export async function obterStatusMesaCore(params: MesaLookupParams): Promise<{
  mesa: MesaPublica;
  sessaoAtiva: SessaoMesaPublica | null;
  aberturaSolicitada: boolean;
} | null> {
  const mesa = await resolverMesaAtiva(params);
  if (!mesa) {
    return null;
  }

  const admin = createAdminSupabaseClient();
  let sessaoAtiva: SessaoMesaPublica | null = null;

  if (mesa.sessao_atual_id) {
    const { data: sessao } = await admin
      .from("sessoes_mesa")
      .select(
        "id, restaurante_id, mesa_id, status, aberta_em, modo_fechamento, qtd_pessoas_divisao, valor_total"
      )
      .eq("id", mesa.sessao_atual_id)
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("status", "ativa")
      .maybeSingle();

    if (sessao) {
      sessaoAtiva = sessao;
    }
  }

  let aberturaSolicitada = mesa.status === "aguardando_abertura";
  if (!sessaoAtiva && !aberturaSolicitada) {
    const { data: chamadoAbertura } = await admin
      .from("chamados_garcom")
      .select("id")
      .eq("mesa_id", mesa.id)
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("tipo", "abertura_mesa")
      .eq("status", "pendente")
      .limit(1)
      .maybeSingle();

    aberturaSolicitada = Boolean(chamadoAbertura);
  }

  return {
    mesa: {
      id: mesa.id,
      restaurante_id: mesa.restaurante_id,
      numero_identificador: mesa.numero_identificador,
      qr_code_token: mesa.qr_code_token,
      status: mesa.status,
      sessao_atual_id: mesa.sessao_atual_id,
    },
    sessaoAtiva,
    aberturaSolicitada,
  };
}
