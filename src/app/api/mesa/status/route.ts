import { NextResponse } from "next/server";
import { connection } from "next/server";
import { obterStatusMesaCore } from "@/features/mesa/server-mesa";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const mesaId = searchParams.get("mesaId");
  const qrToken = searchParams.get("qrToken");
  const restauranteId = searchParams.get("restauranteId");
  const slug = searchParams.get("slug");
  const sessaoIdAtual = searchParams.get("sessaoId");

  try {
    if (!mesaId && !qrToken) {
      return NextResponse.json(
        { ok: false, error: "Parâmetro mesaId obrigatório." },
        { status: 400 }
      );
    }

    const data = await obterStatusMesaCore({
      mesaId,
      qrToken,
      restauranteId,
      slug,
      sessaoIdAtual,
    });

    if (!data) {
      return NextResponse.json(
        { ok: false, error: "Mesa não encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: data.mesa.status,
        sessao_atual_id: data.mesa.sessao_atual_id,
        mesa: data.mesa,
        sessaoAtiva: data.sessaoAtiva,
        aberturaSolicitada: data.aberturaSolicitada,
        totalPagoParcialValor: data.totalPagoParcialValor,
        migracaoMesa: data.migracaoMesa,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("[API /api/mesa/status ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro ao consultar status da mesa." },
      { status: 500 }
    );
  }
}
