"use client";

import {
  Building2,
  CheckCircle2,
  Crown,
  Loader2,
  MapPin,
  Phone,
  Sparkles,
  User,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import {
  generateRestaurantSlug,
  maskCep,
  maskCpfCnpj,
  maskTelefoneBr,
  onlyDigits,
} from "./masks";

interface OnboardingFormProps {
  userEmail: string;
  userName: string | null;
  userAvatarUrl: string | null;
  isMaster: boolean;
}

export function OnboardingForm({
  userEmail,
  userName,
  userAvatarUrl,
  isMaster,
}: OnboardingFormProps) {
  const router = useRouter();

  const [nome, setNome] = useState("");
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [telefone, setTelefone] = useState("");
  const [cep, setCep] = useState("");
  const [endereco, setEndereco] = useState("");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const slugPreview = useMemo(() => generateRestaurantSlug(nome), [nome]);
  const cpfCnpjDigits = onlyDigits(cpfCnpj);
  const documentoTipo =
    cpfCnpjDigits.length === 0
      ? "CPF ou CNPJ"
      : cpfCnpjDigits.length <= 11
        ? "CPF"
        : "CNPJ";

  const handleCepChange = async (raw: string) => {
    const masked = maskCep(raw);
    setCep(masked);
    const digits = onlyDigits(masked);

    if (digits.length === 8) {
      setBuscandoCep(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        if (res.ok) {
          const data = (await res.json()) as {
            erro?: boolean;
            logradouro?: string;
            bairro?: string;
            localidade?: string;
            uf?: string;
          };
          if (!data.erro) {
            const partes = [
              data.logradouro,
              data.bairro,
              data.localidade && data.uf
                ? `${data.localidade}/${data.uf}`
                : data.localidade,
            ].filter(Boolean);
            if (partes.length > 0 && !endereco.trim()) {
              setEndereco(partes.join(", "));
            }
          }
        }
      } catch {
        // ViaCEP é opcional e nunca bloqueia a digitação manual
      } finally {
        setBuscandoCep(false);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (nome.trim().length < 2) {
      setErrorMsg("Informe o nome do seu restaurante, bar ou lancheria.");
      return;
    }

    if (cpfCnpjDigits.length !== 11 && cpfCnpjDigits.length !== 14) {
      setErrorMsg("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
      return;
    }

    const telDigits = onlyDigits(telefone);
    if (telDigits.length < 10 || telDigits.length > 11) {
      setErrorMsg("Informe um telefone/WhatsApp válido com DDD.");
      return;
    }

    const cepDigits = onlyDigits(cep);
    if (cepDigits.length !== 8) {
      setErrorMsg("Informe um CEP válido com 8 dígitos (xxxxx-xxx).");
      return;
    }

    if (endereco.trim().length < 5) {
      setErrorMsg("Informe o endereço completo do estabelecimento.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/onboarding/restaurante", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim(),
          cnpj_cpf: cpfCnpj,
          telefone,
          cep,
          endereco: endereco.trim(),
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        redirectTo?: string;
      };

      if (!response.ok || !data.ok) {
        setErrorMsg(data.error ?? "Não foi possível salvar o perfil do restaurante.");
        return;
      }

      router.push(data.redirectTo || "/painel/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Erro de rede ao cadastrar o restaurante. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-xl space-y-6">
      <div className="flex items-center justify-center gap-3">
        <div className="relative h-10 w-10 overflow-hidden rounded-xl border border-slate-800 bg-[#111827] p-0.5">
          <Image
            src="/Logo.jpeg"
            alt="Logo ComandaX"
            fill
            sizes="40px"
            className="object-contain"
            priority
          />
        </div>
        <span className="text-lg font-semibold tracking-tight text-white">
          ComandaX
        </span>
      </div>

      {/* Cabeçalho do usuário logado */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#111827] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {userAvatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={userAvatarUrl}
              alt={userName ?? userEmail}
              className="h-10 w-10 shrink-0 rounded-full border border-emerald-500/40 object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-[#090E1A]">
              <User className="h-5 w-5 text-emerald-400" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {userName || "Novo Proprietário"}
            </p>
            <p className="truncate text-xs text-slate-400">{userEmail}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase text-emerald-300">
          Passo Único
        </span>
      </div>

      {/* Banner Conta Mestre */}
      {isMaster ? (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 via-cyan-500/15 to-emerald-500/15 px-4 py-3.5 shadow-lg shadow-cyan-500/10">
          <Crown className="h-5 w-5 shrink-0 text-amber-400" />
          <p className="text-xs font-semibold text-amber-200">
            Conta Mestre Detectada • Plano ComandaX Enterprise / AI Completo
            Liberado
          </p>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-slate-800 bg-[#111827] p-6 shadow-xl"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            Configuração Inicial do Estabelecimento
          </span>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Perfil do seu Restaurante
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Preencha os dados abaixo para liberar seu painel operacional, cardápio
            digital e gerador de QR Codes.
          </p>
        </div>

        {errorMsg ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
            {errorMsg}
          </div>
        ) : null}

        <div className="space-y-4">
          {/* 1. Nome do Restaurante */}
          <div>
            <label
              htmlFor="onb-nome"
              className="block text-xs font-medium text-slate-300"
            >
              Nome do Restaurante / Bar / Lancheria *
            </label>
            <div className="relative mt-1.5">
              <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="onb-nome"
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Hamburgueria do Sul"
                className="h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            {nome.trim() ? (
              <p className="mt-1 text-[11px] text-cyan-400">
                Link do cardápio: <span className="font-mono">/{slugPreview}/mesa/...</span>
              </p>
            ) : null}
          </div>

          {/* 2. CPF ou CNPJ + 3. Telefone */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="onb-doc"
                className="flex items-center justify-between text-xs font-medium text-slate-300"
              >
                <span>CPF ou CNPJ *</span>
                <span className="text-[10px] font-semibold uppercase text-cyan-400">
                  {documentoTipo}
                </span>
              </label>
              <input
                id="onb-doc"
                type="text"
                inputMode="numeric"
                required
                value={cpfCnpj}
                onChange={(e) => setCpfCnpj(maskCpfCnpj(e.target.value))}
                placeholder="000.000.000-00 ou 00.000.000/0000-00"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="onb-tel"
                className="block text-xs font-medium text-slate-300"
              >
                Telefone / WhatsApp Comercial *
              </label>
              <div className="relative mt-1.5">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="onb-tel"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={telefone}
                  onChange={(e) => setTelefone(maskTelefoneBr(e.target.value))}
                  placeholder="(55)9 9928-9056"
                  className="h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 4. CEP + 5. Endereço Completo */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="onb-cep"
                className="flex items-center justify-between text-xs font-medium text-slate-300"
              >
                <span>CEP *</span>
                {buscandoCep ? (
                  <Loader2 className="h-3 w-3 animate-spin text-cyan-400" />
                ) : null}
              </label>
              <input
                id="onb-cep"
                type="text"
                inputMode="numeric"
                required
                value={cep}
                onChange={(e) => void handleCepChange(e.target.value)}
                placeholder="99010-000"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="onb-endereco"
                className="block text-xs font-medium text-slate-300"
              >
                Endereço Completo *
              </label>
              <div className="relative mt-1.5">
                <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="onb-endereco"
                  type="text"
                  required
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  placeholder="Rua/Avenida, Número, Bairro, Cidade/UF"
                  className="h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition-colors hover:bg-emerald-400 disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Criando seu ambiente ComandaX...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>Concluir Cadastro e Acessar Painel</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
