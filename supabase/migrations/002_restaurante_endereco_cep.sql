-- ============================================================================
-- ComandaX — Migration 002: Perfil Completo do Restaurante (Endereço, CEP, CPF/CNPJ, Telefone)
-- Script 100% idempotente
-- ============================================================================

ALTER TABLE public.restaurantes
  ADD COLUMN IF NOT EXISTS cnpj_cpf text,
  ADD COLUMN IF NOT EXISTS telefone text,
  ADD COLUMN IF NOT EXISTS cep text,
  ADD COLUMN IF NOT EXISTS endereco text,
  ADD COLUMN IF NOT EXISTS assinatura_status text NOT NULL DEFAULT 'trial';

ALTER TABLE public.equipe_usuarios
  ADD COLUMN IF NOT EXISTS nome text,
  ADD COLUMN IF NOT EXISTS email text;

CREATE INDEX IF NOT EXISTS idx_restaurantes_cep
  ON public.restaurantes (cep)
  WHERE cep IS NOT NULL;
