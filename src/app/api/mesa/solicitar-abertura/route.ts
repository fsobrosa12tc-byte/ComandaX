import { NextResponse } from "next/server";
import { solicitarAberturaMesaCore } from "@/features/mesa/server-mesa";

interface SolicitarAberturaBody {
  mesaId?: string;
  qrToken?: string;
  restauranteId?: string;
  slug?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SolicitarAberturaBody;

    if (!body.mesaId && !body.qrToken) {
      return NextResponse.json(
        { ok: false, error: "Identificador da mesa não informado." },
        { status: 400 }
      );
    }

    const result = await solicitarAberturaMesaCore({
      mesaId: body.mesaId,
      qrToken: body.qrToken,
      restauranteId: body.restauranteId,
      slug: body.slug,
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
    console.error("[API /api/mesa/solicitar-abertura ERROR]", error);
    return NextResponse.json(
      {
        ok: false,
        error: "Erro interno ao processar solicitação de abertura da mesa.",
      },
      { status: 500 }
    );
  }
}
