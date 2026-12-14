import { NextResponse } from "next/server";
import { cancelarMesaVaziaCore } from "@/features/painel/server-salao";

interface CancelarMesaVaziaBody {
  mesaId?: string;
  sessaoMesaId?: string | null;
  motivo?: string | null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CancelarMesaVaziaBody;

    if (!body.mesaId) {
      return NextResponse.json(
        { ok: false, error: "Identificador da mesa é obrigatório." },
        { status: 400 }
      );
    }

    const result = await cancelarMesaVaziaCore({
      mesaId: body.mesaId,
      sessaoMesaId: body.sessaoMesaId,
      motivo: body.motivo,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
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
    console.error("[API /api/salao/cancelar-mesa-vazia ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao cancelar abertura da mesa." },
      { status: 500 }
    );
  }
}
