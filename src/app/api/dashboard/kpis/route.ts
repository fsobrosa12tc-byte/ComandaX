import { connection, NextResponse } from "next/server";
import { computeDashboardKpis } from "@/features/admin/dashboard-kpis";
import { getAdminStaffContext } from "@/features/admin/data";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const period = searchParams.get("period") ?? undefined;
  const from = searchParams.get("from") ?? undefined;
  const to = searchParams.get("to") ?? undefined;

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Sessão não autenticada." },
        { status: 401 }
      );
    }

    const staff = await getAdminStaffContext(["owner", "gerente"]);
    if (!staff) {
      return NextResponse.json(
        { ok: false, error: "Acesso restrito à gerência / Mestre." },
        { status: 403 }
      );
    }

    const data = await computeDashboardKpis(staff, { period, from, to });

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
    console.error("[API /api/dashboard/kpis ERROR]", error);
    return NextResponse.json(
      { ok: false, error: "Erro ao calcular KPIs financeiros." },
      { status: 500 }
    );
  }
}
