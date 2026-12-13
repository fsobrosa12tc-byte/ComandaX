export const MASTER_ADMIN_EMAIL =
  process.env.MASTER_ADMIN_EMAIL?.trim() || "fsobrosa.12tc@gmail.com";

export function isMasterAccount(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase();
}
