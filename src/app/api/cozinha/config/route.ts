import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAuthenticatedStaffContext } from "@/features/painel/data";
import { canConfigureCozinha } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  FormatoImpressaoCozinha,
  ModoOperacaoCozinha,
} from "@/types/database.types";

const ALLOWED_MODOS: ModoOperacaoCozinha[] = ["kanban", "impressao", "hibrido"];
const ALLOWED_FORMATOS: FormatoImpressaoCozinha[] = ["80mm", "58mm", "a4"];

interface ConfigCozinhaBody {
  modoOperacao?: ModoOperacaoCozinha;
  formatoImpressao?: FormatoImpressaoCozinha;
}

export async function PATCH(request: Request) {
  try {
    const staff = await getAuthenticatedStaffContext();
    if (!staff) {
      return NextResponse.json(
        { ok: false, error: "Sessão de staff não autenticada." },
        { status: 401 }
      );
    }

    if (!canConfigureCozinha(staff.role, staff.email)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Apenas Gerente ou Mestre podem alterar configurações da cozinha.",
        },
        { status: 403 }
      );
    }

    const body = (await request.json()) as ConfigCozinhaBody;
    const updates: {
      modo_operacao_cozinha?: ModoOperacaoCozinha;
      formato_impressao_cozinha?: FormatoImpressaoCozinha;
    } = {};

    if (body.modoOperacao && ALLOWED_MODOS.includes(body.modoOperacao)) {
      updates.modo_operacao_cozinha = body.modoOperacao;
    }
    if (
      body.formatoImpressao &&
      ALLOWED_FORMATOS.includes(body.formatoImpressao)
    ) {
      updates.formato_impressao_cozinha = body.formatoImpressao;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { ok: false, error: "Nenhuma configuração válida informada." },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { error } = await admin
      .from("restaurantes")
      .update(updates)
      .eq("id", staff.restauranteId);

    if (error) {
      console.error("[COZINHA CONFIG UPDATE ERROR]", error);
      return NextResponse.json(
        {
          ok: false,
          error:
            "Não foi possível salvar no banco (execute a migration 003_cozinha_sequencia_expediente.sql).",
        },
        { status: 500 }
      );
    }

    revalidatePath("/painel/cozinha");
    return NextResponse.json({ ok: true, data: updates }, { status: 200 });
  } catch (error) {
    console.error("[API /api/cozinha/config ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao salvar configuração da cozinha." },
      { status: 500 }
    );
  }
}
