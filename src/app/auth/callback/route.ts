import { NextResponse, type NextRequest } from "next/server";
import { normalizeAppOrigin } from "@/lib/app-url";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next");
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocal = process.env.NODE_ENV === "development";
  const origin =
    !isLocal && forwardedHost
      ? `https://${forwardedHost}`
      : !isLocal
        ? normalizeAppOrigin(process.env.NEXT_PUBLIC_APP_URL) || requestUrl.origin
        : requestUrl.origin;

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  const supabase = await createServerSupabaseClient();
  const { error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/login?error=oauth`);
  }

  const { data: vinculo } = await supabase
    .from("equipe_usuarios")
    .select("restaurante_id")
    .eq("user_id", user.id)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();

  if (!vinculo) {
    return NextResponse.redirect(`${origin}/onboarding`);
  }

  const safeNext =
    next && next.startsWith("/painel") ? next : "/painel/dashboard";
  return NextResponse.redirect(`${origin}${safeNext}`);
}
