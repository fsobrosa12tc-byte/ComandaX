import { NextResponse, connection } from "next/server";
import { listarMesasLivresCore } from "@/features/mesa/server-mesa";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const restauranteId = searchParams.get("restauranteId");
  const slug = searchParams.get("slug");
  const excludeMesaId = searchParams.get("excludeMesaId");

  if (!restauranteId && !slug) {
    return NextResponse.json(
      { ok: false, error: "Informe restauranteId ou slug." },
      { status: 400 }
    );
  }

  try {
    const mesas = await listarMesasLivresCore({
      restauranteId,
      slug,
      excludeMesaId,
    });

    return NextResponse.json(
      { ok: true, mesas },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("[API /api/mesa/livres ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro ao consultar mesas disponíveis." },
      { status: 500 }
    );
  }
}
