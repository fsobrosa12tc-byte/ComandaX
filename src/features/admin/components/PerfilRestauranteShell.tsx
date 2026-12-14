"use client";

import {
  Building2,
  CheckCircle2,
  Crown,
  Link2,
  Loader2,
  MapPin,
  Printer,
  Save,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  generateRestaurantSlug,
  maskCep,
  maskCpfCnpj,
  maskTelefoneBr,
  onlyDigits,
} from "@/features/onboarding/masks";
import type {
  FormatoImpressaoCozinha,
  ModoOperacaoCozinha,
  PlanoSaas,
  StatusAssinatura,
} from "@/types/database.types";

export interface PerfilRestauranteDados {
  id: string;
  nome: string;
  slug: string;
  cnpj_cpf: string | null;
  telefone: string | null;
  cep: string | null;
  endereco: string | null;
  modo_operacao_cozinha: ModoOperacaoCozinha;
  formato_impressao_cozinha: FormatoImpressaoCozinha;
  plano: PlanoSaas;
  limite_mesas: number;
  ia_upsell_ativa: boolean;
  multi_impressora_ativa: boolean;
  assinatura_status: string;
}

interface PerfilRestauranteShellProps {
  initialData: PerfilRestauranteDados;
}

const PLANO_PRESETS: Record<
  PlanoSaas,
  { limiteMesas: number; ia: boolean; multiImp: boolean }
> = {
  start: { limiteMesas: 15, ia: false, multiImp: false },
  pro: { limiteMesas: 40, ia: true, multiImp: true },
  enterprise: { limiteMesas: 9999, ia: true, multiImp: true },
};

function normalizeStatusAssinatura(value: string): StatusAssinatura {
  if (
    value === "trial" ||
    value === "ativa" ||
    value === "inadimplente" ||
    value === "cancelada"
  ) {
    return value;
  }
  return "ativa";
}

export function PerfilRestauranteShell({
  initialData,
}: PerfilRestauranteShellProps) {
  const router = useRouter();

  const [nome, setNome] = useState(initialData.nome);
  const [slug, setSlug] = useState(initialData.slug);
  const [cnpjCpf, setCnpjCpf] = useState(
    initialData.cnpj_cpf ? maskCpfCnpj(initialData.cnpj_cpf) : ""
  );
  const [telefone, setTelefone] = useState(
    initialData.telefone ? maskTelefoneBr(initialData.telefone) : ""
  );
  const [cep, setCep] = useState(
    initialData.cep ? maskCep(initialData.cep) : ""
  );
  const [endereco, setEndereco] = useState(initialData.endereco ?? "");
  const [modoOperacao, setModoOperacao] = useState<ModoOperacaoCozinha>(
    initialData.modo_operacao_cozinha ?? "hibrido"
  );
  const [formatoImpressao, setFormatoImpressao] =
    useState<FormatoImpressaoCozinha>(
      initialData.formato_impressao_cozinha ?? "80mm"
    );
  const [plano, setPlano] = useState<PlanoSaas>(initialData.plano);
  const [limiteMesas, setLimiteMesas] = useState<number>(
    initialData.limite_mesas
  );
  const [iaUpsellAtiva, setIaUpsellAtiva] = useState<boolean>(
    initialData.ia_upsell_ativa
  );
  const [multiImpressoraAtiva, setMultiImpressoraAtiva] = useState<boolean>(
    initialData.multi_impressora_ativa
  );
  const [assinaturaStatus, setAssinaturaStatus] = useState<StatusAssinatura>(
    normalizeStatusAssinatura(initialData.assinatura_status)
  );

  const [buscandoCep, setBuscandoCep] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const slugNormalizedPreview = generateRestaurantSlug(slug || nome);

  const handlePlanoPreset = (novoPlano: PlanoSaas) => {
    setPlano(novoPlano);
    const preset = PLANO_PRESETS[novoPlano];
    setLimiteMesas(preset.limiteMesas);
    setIaUpsellAtiva(preset.ia);
    setMultiImpressoraAtiva(preset.multiImp);
  };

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
        // ViaCEP é auxiliar e não bloqueia edição manual
      } finally {
        setBuscandoCep(false);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);

    if (nome.trim().length < 2) {
      setErrorMsg("Informe o nome do restaurante.");
      return;
    }

    const cpfCnpjDigits = onlyDigits(cnpjCpf);
    if (
      cpfCnpjDigits.length > 0 &&
      cpfCnpjDigits.length !== 11 &&
      cpfCnpjDigits.length !== 14
    ) {
      setErrorMsg("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/perfil-restaurante", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          restauranteId: initialData.id,
          nome: nome.trim(),
          slug: slugNormalizedPreview,
          cnpj_cpf: cnpjCpf.trim() || null,
          telefone: telefone.trim() || null,
          cep: cep.trim() || null,
          endereco: endereco.trim() || null,
          modo_operacao_cozinha: modoOperacao,
          formato_impressao_cozinha: formatoImpressao,
          plano,
          limite_mesas: Number(limiteMesas) || 15,
          ia_upsell_ativa: iaUpsellAtiva,
          multi_impressora_ativa: multiImpressoraAtiva,
          assinatura_status: assinaturaStatus,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        data?: PerfilRestauranteDados;
      };

      if (!response.ok || !payload.ok || !payload.data) {
        setErrorMsg(payload.error ?? "Erro ao salvar perfil do restaurante.");
        return;
      }

      setSlug(payload.data.slug);
      setNome(payload.data.nome);
      setFeedback(
        "Perfil do restaurante atualizado com sucesso! A barra superior já reflete os novos dados."
      );
      router.refresh();
    } catch {
      setErrorMsg("Falha de conexão ao salvar o perfil do restaurante.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Crown className="h-3.5 w-3.5" />
            Exclusivo Conta Mestre
          </span>
          <h1 className="mt-2 flex items-center gap-2 text-2xl font-semibold text-white">
            <Building2 className="h-6 w-6 text-emerald-400" />
            <span>Editar Perfil do Restaurante</span>
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Controle irrestrito de dados cadastrais, URL pública (slug),
            operação da cozinha e plano SaaS do estabelecimento.
          </p>
        </div>
      </header>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Bloco 1: Identidade & Dados Fiscais */}
        <section className="rounded-2xl border border-slate-800 bg-[#111827] p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-white">
            1. Dados Cadastrais &amp; Identidade Pública
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="perfil-nome"
                className="block text-xs font-medium text-slate-300"
              >
                Nome do Restaurante / Estabelecimento *
              </label>
              <input
                id="perfil-nome"
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="perfil-slug"
                  className="block text-xs font-medium text-slate-300"
                >
                  Slug da URL Pública *
                </label>
                <button
                  type="button"
                  onClick={() => setSlug(generateRestaurantSlug(nome))}
                  className="text-[11px] font-medium text-cyan-400 hover:underline"
                >
                  Gerar do nome
                </button>
              </div>
              <input
                id="perfil-slug"
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 font-mono text-xs text-cyan-300 focus:border-emerald-500 focus:outline-none"
              />
              <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                <Link2 className="h-3 w-3 text-cyan-400" />
                <span>
                  Preview: <code>/{slugNormalizedPreview}/mesa/...</code>
                </span>
              </p>
            </div>

            <div>
              <label
                htmlFor="perfil-doc"
                className="block text-xs font-medium text-slate-300"
              >
                CPF ou CNPJ
              </label>
              <input
                id="perfil-doc"
                type="text"
                inputMode="numeric"
                value={cnpjCpf}
                onChange={(e) => setCnpjCpf(maskCpfCnpj(e.target.value))}
                placeholder="000.000.000-00 ou 00.000.000/0000-00"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="perfil-tel"
                className="block text-xs font-medium text-slate-300"
              >
                Telefone / WhatsApp Comercial
              </label>
              <input
                id="perfil-tel"
                type="text"
                inputMode="numeric"
                value={telefone}
                onChange={(e) => setTelefone(maskTelefoneBr(e.target.value))}
                placeholder="(55)9 9928-9056"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="perfil-cep"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
              >
                <span>CEP</span>
                {buscandoCep ? (
                  <Loader2 className="h-3 w-3 animate-spin text-cyan-400" />
                ) : null}
              </label>
              <input
                id="perfil-cep"
                type="text"
                inputMode="numeric"
                value={cep}
                onChange={(e) => void handleCepChange(e.target.value)}
                placeholder="99010-000"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="perfil-endereco"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
              >
                <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                <span>Endereço Completo</span>
              </label>
              <input
                id="perfil-endereco"
                type="text"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                placeholder="Rua, número, bairro, cidade/UF"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Bloco 2: Operação da Cozinha & Impressão */}
        <section className="rounded-2xl border border-slate-800 bg-[#111827] p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Printer className="h-4 w-4 text-cyan-400" />
            <span>2. Configurações Operacionais da Cozinha &amp; Impressão</span>
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="perfil-modo-cozinha"
                className="block text-xs font-medium text-slate-300"
              >
                Modelo de Operação da Cozinha
              </label>
              <select
                id="perfil-modo-cozinha"
                value={modoOperacao}
                onChange={(e) =>
                  setModoOperacao(e.target.value as ModoOperacaoCozinha)
                }
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="kanban">Kanban Digital</option>
                <option value="impressao">Impressão Térmica</option>
                <option value="hibrido">Híbrido (Kanban + Impressão)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="perfil-formato-imp"
                className="block text-xs font-medium text-slate-300"
              >
                Formato Padrão de Impressão
              </label>
              <select
                id="perfil-formato-imp"
                value={formatoImpressao}
                onChange={(e) =>
                  setFormatoImpressao(e.target.value as FormatoImpressaoCozinha)
                }
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="80mm">Bobina Térmica 80mm</option>
                <option value="58mm">Bobina Térmica 58mm</option>
                <option value="a4">Folha A4</option>
              </select>
            </div>
          </div>
        </section>

        {/* Bloco 3: Plano SaaS, Limite de Mesas & Flags Enterprise */}
        <section className="rounded-2xl border border-slate-800 bg-[#111827] p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <span>3. Plano SaaS, Limite de Mesas &amp; Recursos</span>
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="perfil-plano"
                className="block text-xs font-medium text-slate-300"
              >
                Plano Ativo
              </label>
              <select
                id="perfil-plano"
                value={plano}
                onChange={(e) => handlePlanoPreset(e.target.value as PlanoSaas)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="start">ComandaX Start (R$ 99,90)</option>
                <option value="pro">ComandaX Pro (R$ 169,90)</option>
                <option value="enterprise">
                  ComandaX Enterprise / AI (R$ 249,90)
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="perfil-limite-mesas"
                className="block text-xs font-medium text-slate-300"
              >
                Limite de Mesas
              </label>
              <input
                id="perfil-limite-mesas"
                type="number"
                min={1}
                max={99999}
                value={limiteMesas}
                onChange={(e) => setLimiteMesas(Number(e.target.value))}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="perfil-status-assinatura"
                className="block text-xs font-medium text-slate-300"
              >
                Status da Assinatura
              </label>
              <select
                id="perfil-status-assinatura"
                value={assinaturaStatus}
                onChange={(e) =>
                  setAssinaturaStatus(e.target.value as StatusAssinatura)
                }
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="ativa">Ativa</option>
                <option value="trial">Trial</option>
                <option value="inadimplente">Inadimplente</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-[#090E1A] px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-white">
                  IA de Upsell &amp; Insights Executivos
                </p>
                <p className="text-[11px] text-slate-400">
                  Sugestões contextuais no carrinho e cápsulas na Dashboard
                </p>
              </div>
              <input
                type="checkbox"
                checked={iaUpsellAtiva}
                onChange={(e) => setIaUpsellAtiva(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-[#090E1A] px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-white">
                  Multi-Impressora Térmica (Cozinha / Bar / Copa)
                </p>
                <p className="text-[11px] text-slate-400">
                  Separação automática de comandas ESC/POS por setor
                </p>
              </div>
              <input
                type="checkbox"
                checked={multiImpressoraAtiva}
                onChange={(e) => setMultiImpressoraAtiva(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-500 px-6 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition-colors hover:bg-emerald-400 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{saving ? "Salvando alterações..." : "Salvar Alterações"}</span>
          </button>
        </div>
      </form>
    </main>
  );
}
