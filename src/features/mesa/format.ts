export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
    .format(value)
    .replace(/\u00A0/g, " ");
}

export function formatMesaLabel(numeroIdentificador: string | null | undefined): string {
  const trimmed = numeroIdentificador?.trim() ?? "";
  if (!trimmed) return "Mesa";
  if (/^mesa\b/i.test(trimmed)) return trimmed;
  return `Mesa ${trimmed}`;
}

export function formatNumeroPedido(
  numeroPedidoDia: number | null | undefined,
  numeroSequencial?: number | null
): string {
  const num =
    typeof numeroPedidoDia === "number" && numeroPedidoDia > 0
      ? numeroPedidoDia
      : typeof numeroSequencial === "number" && numeroSequencial > 0
        ? numeroSequencial
        : 1;
  return `#Pedido Nº ${String(num).padStart(3, "0")}`;
}

export function formatNumeroPedidoCurto(
  numero: number | null | undefined
): string {
  const num = typeof numero === "number" && numero >= 0 ? numero : 0;
  return `#${String(num).padStart(3, "0")}`;
}

export function getSaldoAbertoItem(item: {
  subtotal: number;
  pago?: boolean;
  valor_pago?: number | null;
}): number {
  const subtotal = Number(item.subtotal ?? 0);
  if (item.pago) return 0;
  const valorPago = Number(item.valor_pago ?? 0);
  const saldo = Math.max(0, Number((subtotal - valorPago).toFixed(2)));
  return saldo <= 0.01 ? 0 : saldo;
}

export function getValorPagoItem(item: {
  subtotal: number;
  pago?: boolean;
  valor_pago?: number | null;
}): number {
  const subtotal = Number(item.subtotal ?? 0);
  if (item.pago) return Math.max(Number(item.valor_pago ?? 0), subtotal);
  return Math.max(0, Math.min(subtotal, Number(item.valor_pago ?? 0)));
}

export function sanitizeFirstName(rawName: string | null | undefined): string | null {
  if (!rawName) return null;
  const trimmed = rawName.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return trimmed.slice(0, 60);
}
