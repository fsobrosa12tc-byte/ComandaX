import { Suspense } from "react";
import { LoginForm } from "@/features/auth/LoginForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090E1A] px-4 py-12">
      <Suspense
        fallback={
          <div className="h-80 w-full max-w-sm animate-pulse rounded-2xl bg-[#111827]" />
        }
      >
        <LoginForm />
      </Suspense>
    </main>
  );
}
