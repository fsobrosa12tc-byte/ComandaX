import { connection, NextResponse } from "next/server";
import { getAuthenticatedStaffContext } from "@/features/painel/data";
import {
  carregarResumoExpedienteCore,
  encerrarExpedienteCore,
} from "@/features/painel/server-expediente";

export async function GET() {
  await connection();
  try {
    const staff = await getAuthenticatedStaffContext();
    if (!staff) {
      return NextResponse.json(
        { ok: false, error: "Sessão de staff não autenticada." },
        { status: 401 }
      );
    }

    if (
      !staff.isMaster &&
      staff.role !== "owner" &&
      staff.role !== "gerente" &&
      staff.role !== "caixa"
    ) {
      return NextResponse.json(
        { ok: false, error: "Permissão insuficiente para conferência de caixa." },
        { status: 403 }
      );
    }

    const resumo = await carregarResumoExpedienteCore(staff);
    return NextResponse.json(
      { ok: true, data: resumo },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("[API /api/caixa/encerrar-expediente GET ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro ao carregar conferência do expediente." },
      { status: 500 }
    );
  }
}

interface EncerrarExpedienteBody {
  confirmarComMesasAbertas?: boolean;
}

export async function POST(request: Request) {
  try {
    const staff = await getAuthenticatedStaffContext();
    if (!staff) {
      return NextResponse.json(
        { ok: false, error: "Sessão de staff não autenticada." },
        { status: 401 }
      );
    }

    if (
      !staff.isMaster &&
      staff.role !== "owner" &&
      staff.role !== "gerente" &&
      staff.role !== "caixa"
    ) {
      return NextResponse.json(
        { ok: false, error: "Permissão insuficiente para encerrar o expediente." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as EncerrarExpedienteBody;
    const result = await encerrarExpedienteCore(
      staff,
      Boolean(body.confirmarComMesasAbertas)
    );

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result.error,
          mesasAbertasCount: result.mesasAbertasCount,
        },
        { status: result.statusCode }
      );
    }

    return NextResponse.json(
      { ok: true, data: result.data },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("[API /api/caixa/encerrar-expediente POST ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao encerrar expediente." },
      { status: 500 }
    );
  }
}
