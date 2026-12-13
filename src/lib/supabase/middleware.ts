import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isMasterAccount } from "@/lib/auth/master";
import { canAccessPainelRoute, getDefaultRouteForRole } from "./rbac";
import type { Database } from "./types";

function isPlaceholderValue(value: string | undefined): boolean {
  if (!value) return true;
  return (
    value.includes("seu-projeto") ||
    value.includes("your-project") ||
    value.includes("sua_chave_") ||
    value.includes("your-supabase-")
  );
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (isPlaceholderValue(url) || isPlaceholderValue(anonKey)) {
    return response;
  }

  const supabase = createServerClient<Database>(url!, anonKey!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  if (pathname.startsWith("/onboarding")) {
    if (!user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", "/onboarding");
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  if (pathname.startsWith("/painel")) {
    if (!user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const { data: vinculo } = await supabase
      .from("equipe_usuarios")
      .select("role, restaurante_id")
      .eq("user_id", user.id)
      .eq("ativo", true)
      .limit(1)
      .maybeSingle();

    // Usuário autenticado sem restaurante vinculado vai para /onboarding
    if (!vinculo) {
      const onboardingUrl = request.nextUrl.clone();
      onboardingUrl.pathname = "/onboarding";
      return NextResponse.redirect(onboardingUrl);
    }

    // Regra de topo: Conta Mestre tem acesso irrestrito a todas as rotas /painel/*
    if (isMasterAccount(user.email)) {
      return response;
    }

    if (!canAccessPainelRoute(pathname, vinculo.role, user.email)) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = getDefaultRouteForRole(vinculo.role, user.email);
      redirectUrl.searchParams.set("acesso", "restrito");
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}
