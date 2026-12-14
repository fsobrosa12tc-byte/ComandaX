import { NextResponse } from "next/server";
import { solicitarFechamentoMesaCore } from "@/features/mesa/server-mesa";
import type { ModoFechamentoConta } from "@/types/database.types";

interface SolicitarFechamentoBody {
  restauranteId?: string;
  slug?: string;
  mesaId?: string;
  qrToken?: string;
  modoFechamento?: ModoFechamentoConta;
  qtdPessoasDivisao?: number;
  itensIds?: string[];
  valorItensSelecionados?: number;
  valorSolicitado?: number;
  pagadorNome?: string | null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SolicitarFechamentoBody;

    if ((!body.mesaId && !body.qrToken) || !body.modoFechamento) {
      return NextResponse.json(
        { ok: false, error: "Dados inválidos para solicitar fechamento." },
        { status: 400 }
      );
    }

    const result = await solicitarFechamentoMesaCore({
      restauranteId: body.restauranteId,
      slug: body.slug,
      mesaId: body.mesaId,
      qrToken: body.qrToken,
      modoFechamento: body.modoFechamento,
      qtdPessoasDivisao: body.qtdPessoasDivisao,
      itensIds: body.itensIds,
      valorItensSelecionados: body.valorItensSelecionados,
      valorSolicitado: body.valorSolicitado,
      pagadorNome: body.pagadorNome,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { ok: true, data: { chamadoId: result.chamadoId } },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("[API /api/mesa/solicitar-fechamento ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao solicitar fechamento." },
      { status: 500 }
    );
  }
}
