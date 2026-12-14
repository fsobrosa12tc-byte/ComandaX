import { NextResponse } from "next/server";
import { solicitarTrocaMesaCore } from "@/features/mesa/server-mesa";

interface SolicitarTrocaBody {
  restauranteId?: string;
  slug?: string;
  mesaId?: string;
  qrToken?: string;
  mesaDestinoId?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SolicitarTrocaBody;

    if ((!body.mesaId && !body.qrToken) || !body.mesaDestinoId) {
      return NextResponse.json(
        { ok: false, error: "Informe mesa atual e mesa de destino." },
        { status: 400 }
      );
    }

    const result = await solicitarTrocaMesaCore({
      restauranteId: body.restauranteId,
      slug: body.slug,
      mesaId: body.mesaId,
      qrToken: body.qrToken,
      mesaDestinoId: body.mesaDestinoId,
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
    console.error("[API /api/mesa/solicitar-troca ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao solicitar troca de mesa." },
      { status: 500 }
    );
  }
}
