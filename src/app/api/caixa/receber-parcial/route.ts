import { NextResponse } from "next/server";
import { receberParcialCaixaCore } from "@/features/painel/server-receber-parcial";
import type { MeioPagamentoCaixa } from "@/types/database.types";

interface ReceberParcialBody {
  mesaId?: string;
  sessaoMesaId?: string;
  tipo?: "parcial_itens" | "parcial_valor";
  itensIds?: string[];
  qtdPessoasDivisao?: number;
  valorRecebido?: number;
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
    const tipo = body.tipo ?? "parcial_itens";

    if (
      !body.mesaId ||
      !body.sessaoMesaId ||
      !body.meioPagamento ||
      !VALID_MEIOS.includes(body.meioPagamento)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Informe mesa, sessão e meio de pagamento válidos para recebimento.",
        },
        { status: 400 }
      );
    }

    if (
      tipo === "parcial_itens" &&
      (!Array.isArray(body.itensIds) || body.itensIds.length === 0)
    ) {
      return NextResponse.json(
        { ok: false, error: "Selecione ao menos 1 item para pagamento parcial." },
        { status: 400 }
      );
    }

    if (
      tipo === "parcial_valor" &&
      (typeof body.valorRecebido !== "number" ||
        !Number.isFinite(body.valorRecebido) ||
        body.valorRecebido <= 0)
    ) {
      return NextResponse.json(
        { ok: false, error: "Informe o valor da cota para divisão igualitária." },
        { status: 400 }
      );
    }

    const result = await receberParcialCaixaCore({
      mesaId: body.mesaId,
      sessaoMesaId: body.sessaoMesaId,
      tipo,
      itensIds: body.itensIds,
      qtdPessoasDivisao: body.qtdPessoasDivisao,
      valorRecebido: body.valorRecebido,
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
