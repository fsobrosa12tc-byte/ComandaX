"use client";

import {
  Check,
  CheckCircle2,
  Crown,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useState, useTransition } from "react";
import { formatCurrencyBRL } from "@/features/mesa/format";
import {
  canManageEquipeMember,
  getAssignableRolesForActor,
  isMestre,
} from "@/lib/rbac";
import {
  atualizarPlanoSaasAction,
  atualizarRoleMembroAction,
  toggleAtivoMembroAction,
  vincularMembroEquipeAction,
} from "../actions";
import {
  PLANOS_SAAS_CATALOGO,
  type EquipePlanosBootstrapData,
  type PlanoComandax,
  type RoleEquipe,
} from "../types";
import { AdminNav } from "./AdminNav";

interface EquipePlanosShellProps {
  initialData: EquipePlanosBootstrapData;
}

const ROLES: Array<{ value: RoleEquipe; label: string; escopo: string }> = [
  { value: "owner", label: "Owner", escopo: "Acesso total + Planos SaaS" },
  {
    value: "gerente",
    label: "Gerente",
    escopo: "Dashboard, Cardápio, Mesas, Caixa e Salão",
  },
  { value: "caixa", label: "Caixa", escopo: "Frente de Caixa e Salão" },
  { value: "garcom", label: "Garçom", escopo: "Painel do Salão e Chamados" },
];

export function EquipePlanosShell({ initialData }: EquipePlanosShellProps) {
  const [membros, setMembros] = useState(initialData.membros);
  const [planoAtual, setPlanoAtual] = useState<PlanoComandax>(
    initialData.staff.plano
  );
  const [ciclo, setCiclo] = useState<"mensal" | "anual">("mensal");
  const [novoUserId, setNovoUserId] = useState("");
  const [novoNome, setNovoNome] = useState("");
  const [novoEmail, setNovoEmail] = useState("");
  const [novoRole, setNovoRole] = useState<RoleEquipe>("garcom");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isOwner = initialData.staff.isMaster || initialData.staff.role === "owner";
  const assignableRoles = getAssignableRolesForActor(
    initialData.staff.role,
    initialData.staff.email
  );

  const handleVincular = () => {
    if (!novoUserId.trim() || !novoNome.trim() || !novoEmail.trim()) {
      setErrorMsg("Preencha UUID, nome e e-mail do colaborador.");
      return;
    }
    setErrorMsg(null);
    startTransition(async () => {
      const res = await vincularMembroEquipeAction({
        userId: novoUserId,
        nome: novoNome,
        email: novoEmail,
        role: novoRole,
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao vincular colaborador.");
        return;
      }
      setNovoUserId("");
      setNovoNome("");
      setNovoEmail("");
      setFeedback("Colaborador vinculado à equipe com sucesso!");
    });
  };

  const handleChangeRole = (membroId: string, role: RoleEquipe) => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await atualizarRoleMembroAction({ membroId, role });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao atualizar papel.");
        return;
      }
      setMembros((prev) =>
        prev.map((m) => (m.id === membroId ? { ...m, role } : m))
      );
      setFeedback("Permissão RBAC atualizada.");
    });
  };

  const handleToggleAtivo = (membroId: string, ativoAtual: boolean) => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await toggleAtivoMembroAction({
        membroId,
        ativo: !ativoAtual,
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao alterar status.");
        return;
      }
      setMembros((prev) =>
        prev.map((m) => (m.id === membroId ? { ...m, ativo: !ativoAtual } : m))
      );
    });
  };

  const handleSelecionarPlano = (plano: PlanoComandax) => {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await atualizarPlanoSaasAction({ plano, ciclo });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao alterar plano.");
        return;
      }
      setPlanoAtual(plano);
      setFeedback(
        `Plano atualizado para ComandaX ${plano.toUpperCase()} (${
          ciclo === "anual" ? "Anual — 2 meses grátis" : "Mensal"
        })!`
      );
    });
  };

  return (
    <main className="space-y-8">
      <AdminNav />

      <header className="border-b border-slate-800 pb-5">
        <span className="text-xs font-medium uppercase tracking-wider text-cyan-400">
          {initialData.staff.restauranteNome} • Governança &amp; Assinatura
        </span>
        <h1 className="mt-1 text-2xl font-semibold text-white">
          Controle de Equipe (RBAC) &amp; Planos SaaS
        </h1>
      </header>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      ) : null}

      {/* Controle de Equipe RBAC */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-semibold text-white">
            Equipe Interna &amp; Permissões (RBAC)
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => (
            <div
              key={r.value}
              className="rounded-xl border border-slate-800 bg-[#111827] p-3.5"
            >
              <p className="text-xs font-semibold text-white">{r.label}</p>
              <p className="mt-1 text-[11px] text-slate-400">{r.escopo}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              placeholder="Nome completo"
              className="h-10 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
            />
            <input
              type="email"
              value={novoEmail}
              onChange={(e) => setNovoEmail(e.target.value)}
              placeholder="E-mail"
              className="h-10 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
            />
            <input
              type="text"
              value={novoUserId}
              onChange={(e) => setNovoUserId(e.target.value)}
              placeholder="UUID do Auth"
              className="h-10 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
            />
            <select
              value={novoRole}
              onChange={(e) => setNovoRole(e.target.value as RoleEquipe)}
              className="h-10 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
            >
              {ROLES.filter((r) => assignableRoles.includes(r.value)).map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isPending}
              onClick={handleVincular}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950"
            >
              <UserPlus className="h-4 w-4" />
              <span>Vincular</span>
            </button>
          </div>

          <div className="mt-4 space-y-2.5">
            {membros.map((membro) => {
              const podeGerenciarMembro = canManageEquipeMember({
                actorRole: initialData.staff.role,
                actorEmail: initialData.staff.email,
                targetCurrentRole: membro.role,
                targetEmail: membro.email,
              });
              const membroIsMestre = isMestre(membro.email);
              const rolesParaMembro = podeGerenciarMembro
                ? ROLES.filter((r) => assignableRoles.includes(r.value))
                : ROLES;

              return (
              <div
                key={membro.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090E1A] px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-cyan-400" />
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-white">{membro.nome}</p>
                      {membroIsMestre ? (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          MESTRE
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {membro.email} • {membro.ativo ? "Ativo" : "Desativado"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={membro.role}
                    disabled={isPending || !podeGerenciarMembro}
                    onChange={(e) =>
                      handleChangeRole(membro.id, e.target.value as RoleEquipe)
                    }
                    className="h-9 rounded-lg border border-slate-800 bg-[#111827] px-2.5 text-xs text-white disabled:opacity-50"
                  >
                    {rolesParaMembro.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={
                      isPending ||
                      !podeGerenciarMembro ||
                      membro.user_id === initialData.staff.userId
                    }
                    onClick={() => handleToggleAtivo(membro.id, membro.ativo)}
                    className={`h-9 rounded-lg border px-3 text-xs font-semibold disabled:opacity-40 ${
                      membro.ativo
                        ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    }`}
                  >
                    {membro.ativo ? "Desativar" : "Reativar"}
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Planos SaaS ComandaX */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-semibold text-white">
              Assinatura &amp; Planos ComandaX
            </h2>
          </div>

          <div className="inline-flex rounded-xl border border-slate-800 bg-[#111827] p-1">
            <button
              type="button"
              onClick={() => setCiclo("mensal")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                ciclo === "mensal"
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400"
              }`}
            >
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setCiclo("anual")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                ciclo === "anual"
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400"
              }`}
            >
              Anual (2 meses grátis)
            </button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {PLANOS_SAAS_CATALOGO.map((plano) => {
            const isCurrent = planoAtual === plano.id;
            const precoExibido =
              ciclo === "anual"
                ? plano.precoAnualEquivalente
                : plano.precoMensal;

            return (
              <article
                key={plano.id}
                className={`flex flex-col justify-between rounded-2xl border p-6 ${
                  plano.destaque
                    ? "border-emerald-500/60 bg-gradient-to-b from-emerald-500/10 to-[#111827]"
                    : "border-slate-800 bg-[#111827]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-white">
                      {plano.nome}
                    </h3>
                    {isCurrent ? (
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                        Plano Atual
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-white">
                      {formatCurrencyBRL(precoExibido)}
                    </span>
                    <span className="text-xs text-slate-400">/mês</span>
                  </div>
                  {ciclo === "anual" ? (
                    <p className="mt-1 text-[11px] text-emerald-400">
                      Cobrança anual (equivalente a 10 meses — 2 meses grátis)
                    </p>
                  ) : null}

                  <ul className="mt-5 space-y-2.5 text-xs text-slate-300">
                    {plano.recursos.map((rec) => (
                      <li key={rec} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isPending || isCurrent || !isOwner}
                  onClick={() => handleSelecionarPlano(plano.id)}
                  className={`mt-6 flex min-h-11 w-full items-center justify-center rounded-xl text-xs font-semibold transition-colors ${
                    isCurrent
                      ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
                  }`}
                >
                  {isCurrent
                    ? "Plano Ativo"
                    : isOwner
                      ? `Migrar para ${plano.nome}`
                      : "Somente Owner pode alterar"}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
