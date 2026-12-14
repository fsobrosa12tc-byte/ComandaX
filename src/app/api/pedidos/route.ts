import { NextResponse } from "next/server";
import {
  criarPedidoMesaCore,
  type CriarPedidoItemInput,
} from "@/features/mesa/server-mesa";

interface CriarPedidoBody {
  restauranteId?: string;
  slug?: string;
  mesaId?: string;
  qrToken?: string;
  sessaoMesaId?: string | null;
  clienteNomeOpcional?: string | null;
  observacoes?: string | null;
  origemIaUpsell?: boolean;
  modoGarcom?: boolean;
  itens?: CriarPedidoItemInput[];
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CriarPedidoBody;

    if (!body.mesaId && !body.qrToken) {
      return NextResponse.json(
        { ok: false, error: "Identificador da mesa não informado." },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.itens) || body.itens.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Adicione ao menos um item ao pedido." },
        { status: 400 }
      );
    }

    const result = await criarPedidoMesaCore({
      restauranteId: body.restauranteId,
      slug: body.slug,
      mesaId: body.mesaId,
      qrToken: body.qrToken,
      sessaoMesaId: body.sessaoMesaId,
      clienteNomeOpcional: body.clienteNomeOpcional,
      observacoes: body.observacoes,
      origemIaUpsell: body.origemIaUpsell,
      modoGarcom: body.modoGarcom,
      itens: body.itens,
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
        status: 201,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("[API /api/pedidos ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao registrar o pedido." },
      { status: 500 }
    );
  }
}
