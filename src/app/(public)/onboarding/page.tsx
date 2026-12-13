import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OnboardingForm } from "@/features/onboarding/OnboardingForm";
import { isMasterAccount } from "@/lib/auth/master";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function OnboardingContent() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    redirect("/login?next=/onboarding");
  }

  const metadata = user.user_metadata as
    | { full_name?: string; name?: string; avatar_url?: string; picture?: string }
    | undefined;

  return (
    <OnboardingForm
      userEmail={user.email}
      userName={metadata?.full_name ?? metadata?.name ?? null}
      userAvatarUrl={metadata?.avatar_url ?? metadata?.picture ?? null}
      isMaster={isMasterAccount(user.email)}
    />
  );
}

export default function OnboardingPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090E1A] px-4 py-12">
      <Suspense
        fallback={
          <div className="h-[480px] w-full max-w-xl animate-pulse rounded-2xl bg-[#111827]" />
        }
      >
        <OnboardingContent />
      </Suspense>
    </main>
  );
}
