-- ============================================================================
-- ComandaX — Migration 005: Quitação Parcial de Item Compartilhado por N Pessoas
-- Idempotente: segura para reexecução no Supabase SQL Editor
-- ============================================================================

ALTER TABLE public.pedido_itens
  ADD COLUMN IF NOT EXISTS valor_pago numeric(10, 2) NOT NULL DEFAULT 0.00;

-- Backfill seguro para itens que já estavam marcados como pagos na migration 004
UPDATE public.pedido_itens
   SET valor_pago = subtotal
 WHERE pago = true
   AND COALESCE(valor_pago, 0) = 0;

CREATE INDEX IF NOT EXISTS idx_pedido_itens_restaurante_valor_pago
  ON public.pedido_itens (restaurante_id, pedido_id, pago, valor_pago);
