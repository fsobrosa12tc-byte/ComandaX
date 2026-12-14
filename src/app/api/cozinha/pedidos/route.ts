import { connection, NextResponse } from "next/server";
import { loadCozinhaBootstrap } from "@/features/cozinha/data";

export async function GET() {
  await connection();
  try {
    const data = await loadCozinhaBootstrap();
    if (!data) {
      return NextResponse.json(
        { ok: false, error: "Sessão de staff não autenticada." },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { ok: true, data },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("[API /api/cozinha/pedidos GET ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro ao atualizar pedidos da cozinha." },
      { status: 500 }
    );
  }
}
