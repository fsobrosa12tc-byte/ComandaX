export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
    .format(value)
    .replace(/\u00A0/g, " ");
}

export function sanitizeFirstName(rawName: string | null | undefined): string | null {
  if (!rawName) return null;
  const trimmed = rawName.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return trimmed.slice(0, 60);
}
