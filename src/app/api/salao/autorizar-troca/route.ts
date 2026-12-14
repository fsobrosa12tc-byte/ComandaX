import { NextResponse } from "next/server";
import { autorizarTrocaMesaCore } from "@/features/painel/server-salao";

interface AutorizarTrocaBody {
  chamadoId?: string;
  mesaOrigemId?: string;
  mesaDestinoId?: string;
  acao?: "autorizar" | "recusar";
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AutorizarTrocaBody;

    if (!body.chamadoId && (!body.mesaOrigemId || !body.mesaDestinoId)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Informe o chamado ou as mesas de origem e destino.",
        },
        { status: 400 }
      );
    }

    const result = await autorizarTrocaMesaCore({
      chamadoId: body.chamadoId,
      mesaOrigemId: body.mesaOrigemId,
      mesaDestinoId: body.mesaDestinoId,
      acao: body.acao,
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
    console.error("[API /api/salao/autorizar-troca ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao processar troca de mesa." },
      { status: 500 }
    );
  }
}
