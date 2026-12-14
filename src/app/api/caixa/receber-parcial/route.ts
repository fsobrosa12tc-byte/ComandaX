import { NextResponse } from "next/server";
import { receberParcialCaixaCore } from "@/features/painel/server-receber-parcial";
import type { MeioPagamentoCaixa } from "@/types/database.types";

interface ReceberParcialBody {
  mesaId?: string;
  sessaoMesaId?: string;
  itensIds?: string[];
  meioPagamento?: MeioPagamentoCaixa;
  pagadorNome?: string | null;
  encerrarSeZerar?: boolean;
}

const VALID_MEIOS: MeioPagamentoCaixa[] = [
  "credito",
  "debito",
  "pix",
  "dinheiro",
];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ReceberParcialBody;

    if (
      !body.mesaId ||
      !body.sessaoMesaId ||
      !Array.isArray(body.itensIds) ||
      body.itensIds.length === 0 ||
      !body.meioPagamento ||
      !VALID_MEIOS.includes(body.meioPagamento)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Informe mesa, sessão, itens e meio de pagamento válidos para recebimento.",
        },
        { status: 400 }
      );
    }

    const result = await receberParcialCaixaCore({
      mesaId: body.mesaId,
      sessaoMesaId: body.sessaoMesaId,
      itensIds: body.itensIds,
      meioPagamento: body.meioPagamento,
      pagadorNome: body.pagadorNome,
      encerrarSeZerar: body.encerrarSeZerar,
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
    console.error("[API /api/caixa/receber-parcial ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro interno ao registrar recebimento parcial." },
      { status: 500 }
    );
  }
}
