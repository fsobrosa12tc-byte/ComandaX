import { NextResponse, type NextRequest } from "next/server";
import { normalizeAppOrigin } from "@/lib/app-url";
import {
  canAccessPainelRoute,
  getDefaultRouteForRole,
  isMestre,
} from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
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

  const reader = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : supabase;

  const { data: vinculo } = await reader
    .from("equipe_usuarios")
    .select("restaurante_id, role")
    .eq("user_id", user.id)
    .eq("ativo", true)
    .limit(1)
    .maybeSingle();

  if (!vinculo && !isMestre(user.email)) {
    return NextResponse.redirect(`${origin}/onboarding`);
  }

  const effectiveRole = vinculo?.role ?? (isMestre(user.email) ? "owner" : null);
  const defaultDest = getDefaultRouteForRole(effectiveRole, user.email);
  const safeNext =
    next &&
    next.startsWith("/painel") &&
    canAccessPainelRoute(next, effectiveRole, user.email)
      ? next
      : defaultDest;

  return NextResponse.redirect(`${origin}${safeNext}`);
}
