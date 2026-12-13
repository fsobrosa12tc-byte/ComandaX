import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  return (
    value.includes("seu-projeto") ||
    value.includes("your-project") ||
    value.includes("sua_chave_") ||
    value.includes("your-supabase-")
  );
}

export async function GET() {
  const startedAt = Date.now();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (isPlaceholder(url) || isPlaceholder(anonKey)) {
    return NextResponse.json(
      {
        status: "unconfigured",
        connected: false,
        latency_ms: Date.now() - startedAt,
        rls_active: null,
        tenants_ativos_count: 0,
        mesas_visiveis_count: 0,
        message:
          "Variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY ainda estão com valores placeholder no .env.local.",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }

  try {
    const supabase = await createServerSupabaseClient();

    const [restaurantesRes, mesasRes, equipeRlsProbeRes] = await Promise.all([
      supabase
        .from("restaurantes")
        .select("id", { count: "exact", head: true })
        .eq("ativo", true),
      supabase.from("mesas").select("id", { count: "exact", head: true }),
      // Sonda RLS: cliente anônimo NÃO pode ver registros em equipe_usuarios
      supabase
        .from("equipe_usuarios")
        .select("id", { count: "exact", head: true }),
    ]);

    const latencyMs = Date.now() - startedAt;

    if (restaurantesRes.error || mesasRes.error) {
      return NextResponse.json(
        {
          status: "error",
          connected: false,
          latency_ms: latencyMs,
          rls_active: null,
          tenants_ativos_count: 0,
          mesas_visiveis_count: 0,
          details: {
            restaurantes_error: restaurantesRes.error?.message ?? null,
            mesas_error: mesasRes.error?.message ?? null,
          },
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    const rlsActive =
      Boolean(equipeRlsProbeRes.error) || (equipeRlsProbeRes.count ?? 0) === 0;

    return NextResponse.json(
      {
        status: "ok",
        connected: true,
        latency_ms: latencyMs,
        rls_active: rlsActive,
        tenants_ativos_count: restaurantesRes.count ?? 0,
        mesas_visiveis_count: mesasRes.count ?? 0,
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        connected: false,
        latency_ms: Date.now() - startedAt,
        rls_active: null,
        tenants_ativos_count: 0,
        mesas_visiveis_count: 0,
        message: err instanceof Error ? err.message : "Erro ao conectar ao Supabase.",
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
