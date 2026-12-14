"use client";

import { LogIn } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  canAccessPainelRoute,
  getDefaultRouteForRole,
  isMestre,
} from "@/lib/rbac";
import { createClient } from "@/lib/supabase/client";

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const authErrorParam = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    authErrorParam === "oauth"
      ? "Não foi possível concluir o login com Google. Tente novamente."
      : null
  );

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setErrorMsg("Erro ao iniciar login com Google. Verifique o provedor OAuth no Supabase.");
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg("Erro ao conectar ao Supabase Auth.");
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user) {
        setErrorMsg("E-mail ou senha inválidos.");
        return;
      }

      const { data: vinculo } = await supabase
        .from("equipe_usuarios")
        .select("restaurante_id, role")
        .eq("user_id", data.user.id)
        .eq("ativo", true)
        .limit(1)
        .maybeSingle();

      if (!vinculo && !isMestre(data.user.email)) {
        router.push("/onboarding");
      } else {
        const effectiveRole =
          vinculo?.role ?? (isMestre(data.user.email) ? "owner" : null);
        const defaultDest = getDefaultRouteForRole(
          effectiveRole,
          data.user.email
        );
        const target =
          nextPath &&
          nextPath.startsWith("/painel") &&
          canAccessPainelRoute(nextPath, effectiveRole, data.user.email)
            ? nextPath
            : defaultDest;
        router.push(target);
      }
      router.refresh();
    } catch {
      setErrorMsg("Erro ao conectar ao Supabase Auth. Verifique o .env.local.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-sm space-y-5 rounded-2xl border border-slate-800 bg-[#111827] p-6 shadow-xl">
      <div className="flex flex-col items-center text-center">
        <div className="relative h-14 w-14 overflow-hidden rounded-2xl border border-emerald-500/30 bg-[#090E1A] p-1">
          <Image
            src="/Logo.jpeg"
            alt="Logo ComandaX"
            fill
            sizes="56px"
            className="object-contain"
            priority
          />
        </div>
        <h1 className="mt-3 text-xl font-semibold text-white">
          Acesso ao Painel ComandaX
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Entre com Google ou com sua conta da equipe
        </p>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
          {errorMsg}
        </div>
      ) : null}

      <button
        type="button"
        disabled={googleLoading || loading}
        onClick={handleGoogleLogin}
        className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-700 bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-60"
      >
        <GoogleIcon />
        <span>
          {googleLoading ? "Redirecionando para o Google..." : "Entrar com Google"}
        </span>
      </button>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-slate-800" />
        <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-slate-500">
          ou com e-mail
        </span>
        <div className="flex-grow border-t border-slate-800" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-3">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-slate-300"
            >
              E-mail
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="gerente@restaurante.com.br"
              className="mt-1 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-slate-300"
            >
              Senha
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || googleLoading}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" />
          <span>{loading ? "Entrando..." : "Entrar no Painel"}</span>
        </button>
      </form>
    </div>
  );
}
