import { NextResponse } from "next/server";
import { fecharMesaStaffCore } from "@/features/painel/server-fechar-mesa";
import type {
  MeioPagamentoCaixa,
  ModoFechamentoConta,
} from "@/types/database.types";

interface FecharMesaBody {
  mesaId?: string;
  sessaoMesaId?: string | null;
  meioPagamentoCaixa?: MeioPagamentoCaixa | null;
  modoFechamento?: ModoFechamentoConta | null;
  qtdPessoasDivisao?: number | null;
  valorBase?: number | null;
  ajusteGerencial?: number | null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as FecharMesaBody;

    if (!body.mesaId) {
      return NextResponse.json(
        { ok: false, error: "Identificador da mesa é obrigatório." },
        { status: 400 }
      );
    }

    const result = await fecharMesaStaffCore({
      mesaId: body.mesaId,
      sessaoMesaId: body.sessaoMesaId,
      meioPagamentoCaixa: body.meioPagamentoCaixa,
      modoFechamento: body.modoFechamento,
      qtdPessoasDivisao: body.qtdPessoasDivisao,
      valorBase: body.valorBase,
      ajusteGerencial: body.ajusteGerencial,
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
    console.error("[API /api/mesa/fechar ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao fechar e liberar a mesa." },
      { status: 500 }
    );
  }
}
