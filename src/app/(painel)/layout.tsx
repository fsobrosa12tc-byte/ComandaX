import { Suspense, type ReactNode } from "react";
import { PainelNavbar } from "@/components/painel/PainelNavbar";
import { isMasterAccount } from "@/lib/auth/master";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { PlanoComandax, RoleEquipe } from "@/types/database.types";

async function PainelNavbarLoader() {
  let restauranteNome = "Painel Operacional";
  let userEmail: string | null = null;
  let plano: PlanoComandax = "start";
  let role: RoleEquipe = "garcom";
  let isMaster = false;
  let isAuthenticated = false;

  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        isAuthenticated = true;
        userEmail = user.email ?? null;
        isMaster = isMasterAccount(user.email);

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

        if (vinculo) {
          role = vinculo.role;
        }
        if (isMaster) {
          role = "owner";
          plano = "enterprise";
        }

        let restauranteId = vinculo?.restaurante_id ?? null;
        if (!restauranteId && isMaster) {
          const { data: firstRest } = await reader
            .from("restaurantes")
            .select("id")
            .eq("ativo", true)
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle();
          restauranteId = firstRest?.id ?? null;
        }

        if (restauranteId) {
          const { data: rest } = await reader
            .from("restaurantes")
            .select("nome, plano")
            .eq("id", restauranteId)
            .maybeSingle();
          if (rest) {
            restauranteNome = rest.nome;
            plano = isMaster ? "enterprise" : rest.plano;
          }
        }
      }
    } catch {
      // Fallback silencioso para manter o layout operacional
    }
  }

  return (
    <PainelNavbar
      restauranteNome={restauranteNome}
      userEmail={userEmail}
      plano={plano}
      role={role}
      isMaster={isMaster}
      isAuthenticated={isAuthenticated}
    />
  );
}

export default function PainelLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#090E1A] text-slate-50">
      <Suspense
        fallback={
          <div className="h-16 border-b border-slate-800 bg-[#090E1A]/95" />
        }
      >
        <PainelNavbarLoader />
      </Suspense>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</div>
    </div>
  );
}
