-- ============================================================================
-- ComandaX — Migration 006: Troca de Mesa Autorizada & Cancelamento Sem Consumo
-- Idempotente: segura para reexecução no Supabase SQL Editor
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_chamado_garcom') THEN
    ALTER TYPE public.tipo_chamado_garcom ADD VALUE IF NOT EXISTS 'troca_mesa';
  END IF;
END
$$;

ALTER TABLE public.chamados_garcom
  ADD COLUMN IF NOT EXISTS mesa_destino_id uuid REFERENCES public.mesas(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_chamados_garcom_mesa_destino
  ON public.chamados_garcom (restaurante_id, mesa_destino_id, status)
  WHERE mesa_destino_id IS NOT NULL;
