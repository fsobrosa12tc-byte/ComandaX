import { isMasterAccount } from "@/lib/auth/master";
import type { RoleEquipe } from "@/types/database.types";

export const ROUTE_ROLE_PERMISSIONS: Array<{
  prefix: string;
  roles: RoleEquipe[];
}> = [
  { prefix: "/painel/admin", roles: ["owner", "gerente"] },
  { prefix: "/painel/dashboard", roles: ["owner", "gerente"] },
  { prefix: "/painel/caixa", roles: ["owner", "gerente", "caixa"] },
  { prefix: "/painel/cozinha", roles: ["owner", "gerente", "garcom", "caixa"] },
  { prefix: "/painel/salao", roles: ["owner", "gerente", "garcom", "caixa"] },
  { prefix: "/painel", roles: ["owner", "gerente", "garcom", "caixa"] },
];

export function hasPermission(
  role: RoleEquipe | null | undefined,
  allowedRoles: RoleEquipe[],
  email?: string | null
): boolean {
  if (isMasterAccount(email)) return true;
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
  if (isMasterAccount(email)) return true;
  const rule = ROUTE_ROLE_PERMISSIONS.find((item) =>
    pathname.startsWith(item.prefix)
  );
  if (!rule) return true;
  if (!role) return false;
  return rule.roles.includes(role);
}

export function getDefaultRouteForRole(
  role: RoleEquipe,
  email?: string | null
): string {
  if (isMasterAccount(email)) return "/painel/dashboard";
  if (role === "owner" || role === "gerente") return "/painel/dashboard";
  if (role === "caixa") return "/painel/caixa";
  return "/painel/salao";
}
