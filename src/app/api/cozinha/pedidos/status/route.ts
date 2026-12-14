import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAuthenticatedStaffContext } from "@/features/painel/data";
import { canAdvanceCozinhaStatus } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { StatusPedido } from "@/types/database.types";

const ALLOWED_STATUS: StatusPedido[] = [
  "recebido",
  "em_preparo",
  "pronto",
  "entregue",
];

interface UpdatePedidoStatusBody {
  pedidoId?: string;
  status?: StatusPedido;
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

    if (!canAdvanceCozinhaStatus(staff.role, staff.email)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Perfil Caixa atua apenas para visualização e impressão na Cozinha.",
        },
        { status: 403 }
      );
    }

    const body = (await request.json()) as UpdatePedidoStatusBody;
    if (!body.pedidoId || !body.status || !ALLOWED_STATUS.includes(body.status)) {
      return NextResponse.json(
        { ok: false, error: "Dados inválidos para atualizar status do pedido." },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();

    const { data: pedido, error: fetchError } = await admin
      .from("pedidos")
      .select("id, restaurante_id")
      .eq("id", body.pedidoId)
      .maybeSingle();

    if (fetchError || !pedido) {
      return NextResponse.json(
        { ok: false, error: "Pedido não encontrado." },
        { status: 404 }
      );
    }

    if (!staff.isMaster && pedido.restaurante_id !== staff.restauranteId) {
      return NextResponse.json(
        { ok: false, error: "Acesso negado ao pedido de outro restaurante." },
        { status: 403 }
      );
    }

    const { error: updateError } = await admin
      .from("pedidos")
      .update({ status: body.status })
      .eq("id", pedido.id)
      .eq("restaurante_id", pedido.restaurante_id);

    if (updateError) {
      console.error("[COZINHA STATUS UPDATE ERROR]", updateError);
      return NextResponse.json(
        { ok: false, error: "Erro ao atualizar status do pedido." },
        { status: 500 }
      );
    }

    revalidatePath("/painel/cozinha");
    revalidatePath("/painel/salao");

    return NextResponse.json(
      { ok: true, data: { pedidoId: pedido.id, status: body.status } },
      { status: 200 }
    );
  } catch (error) {
    console.error("[API /api/cozinha/pedidos/status ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao atualizar pedido." },
      { status: 500 }
    );
  }
}
