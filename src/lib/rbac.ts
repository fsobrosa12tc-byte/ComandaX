import { MASTER_ADMIN_EMAIL, isMasterAccount } from "@/lib/auth/master";
import type { RoleEquipe } from "@/types/database.types";

export { MASTER_ADMIN_EMAIL, isMasterAccount };

export type NivelAcesso = "mestre" | RoleEquipe;

export function isMestre(email?: string | null): boolean {
  return isMasterAccount(email);
}

export function resolveNivelAcesso(
  role: RoleEquipe | null | undefined,
  email?: string | null
): NivelAcesso | null {
  if (isMestre(email)) return "mestre";
  return role ?? null;
}

export const ROUTE_ROLE_PERMISSIONS: Array<{
  prefix: string;
  roles: RoleEquipe[];
  masterOnly?: boolean;
}> = [
  {
    prefix: "/painel/perfil-restaurante",
    roles: [],
    masterOnly: true,
  },
  { prefix: "/painel/admin", roles: ["owner", "gerente"] },
  { prefix: "/painel/dashboard", roles: ["owner", "gerente"] },
  { prefix: "/painel/caixa", roles: ["owner", "gerente", "caixa"] },
  {
    prefix: "/painel/cozinha",
    roles: ["owner", "gerente", "garcom", "caixa"],
  },
  {
    prefix: "/painel/salao",
    roles: ["owner", "gerente", "garcom", "caixa"],
  },
  {
    prefix: "/painel",
    roles: ["owner", "gerente", "garcom", "caixa"],
  },
];

export function hasPermission(
  role: RoleEquipe | null | undefined,
  allowedRoles: RoleEquipe[],
  email?: string | null
): boolean {
  if (isMestre(email)) return true;
  if (!role) return false;
  return allowedRoles.includes(role);
}

export function requireRole(
  role: RoleEquipe | null | undefined,
  allowedRoles: RoleEquipe[],
  email?: string | null
): void {
  if (!hasPermission(role, allowedRoles, email)) {
    throw new Error("Acesso negado: permissão insuficiente para esta ação.");
  }
}

export function canAccessPainelRoute(
  pathname: string,
  role: RoleEquipe | null | undefined,
  email?: string | null
): boolean {
  if (isMestre(email)) return true;
  const rule = ROUTE_ROLE_PERMISSIONS.find((item) =>
    pathname.startsWith(item.prefix)
  );
  if (!rule) return true;
  if (rule.masterOnly) return false;
  if (!role) return false;
  return rule.roles.includes(role);
}

export function getDefaultRouteForRole(
  role: RoleEquipe | null | undefined,
  email?: string | null
): string {
  if (isMestre(email)) return "/painel/dashboard";
  if (role === "owner" || role === "gerente") return "/painel/dashboard";
  if (role === "caixa") return "/painel/caixa";
  return "/painel/salao";
}

export function canEditRestaurantProfile(email?: string | null): boolean {
  return isMestre(email);
}

export function canAccessDashboard(
  role: RoleEquipe | null | undefined,
  email?: string | null
): boolean {
  return hasPermission(role, ["owner", "gerente"], email);
}

export function canOperateCaixa(
  role: RoleEquipe | null | undefined,
  email?: string | null
): boolean {
  return hasPermission(role, ["owner", "gerente", "caixa"], email);
}

export function canOperateSalao(
  role: RoleEquipe | null | undefined,
  email?: string | null
): boolean {
  return hasPermission(role, ["owner", "gerente", "garcom"], email);
}

export function canAdvanceCozinhaStatus(
  role: RoleEquipe | null | undefined,
  email?: string | null
): boolean {
  return hasPermission(role, ["owner", "gerente", "garcom"], email);
}

export function canConfigureCozinha(
  role: RoleEquipe | null | undefined,
  email?: string | null
): boolean {
  return hasPermission(role, ["owner", "gerente"], email);
}

export function getAssignableRolesForActor(
  actorRole: RoleEquipe | null | undefined,
  actorEmail?: string | null
): RoleEquipe[] {
  if (isMestre(actorEmail)) {
    return ["owner", "gerente", "caixa", "garcom"];
  }
  if (actorRole === "owner") {
    return ["owner", "gerente", "caixa", "garcom"];
  }
  if (actorRole === "gerente") {
    return ["caixa", "garcom"];
  }
  return [];
}

export function canManageEquipeMember(params: {
  actorRole: RoleEquipe | null | undefined;
  actorEmail?: string | null;
  targetCurrentRole?: RoleEquipe | null;
  targetNewRole?: RoleEquipe | null;
  targetEmail?: string | null;
}): boolean {
  const {
    actorRole,
    actorEmail,
    targetCurrentRole,
    targetNewRole,
    targetEmail,
  } = params;

  if (isMestre(actorEmail)) return true;

  // Ninguém além do próprio Mestre pode alterar ou desativar o Mestre
  if (isMestre(targetEmail)) return false;

  if (actorRole === "owner") {
    return true;
  }

  if (actorRole === "gerente") {
    const allowedTargetRoles: RoleEquipe[] = ["caixa", "garcom"];
    if (
      targetCurrentRole &&
      !allowedTargetRoles.includes(targetCurrentRole)
    ) {
      return false;
    }
    if (targetNewRole && !allowedTargetRoles.includes(targetNewRole)) {
      return false;
    }
    return true;
  }

  return false;
}
