-- ============================================================================
-- ComandaX — Migration 003: Cozinha Kanban, Sequência por Expediente & Modos
-- Idempotente: segura para reexecução no Supabase SQL Editor
-- ============================================================================

-- 1. Novas colunas operacionais na tabela restaurantes
ALTER TABLE public.restaurantes
  ADD COLUMN IF NOT EXISTS sequencia_pedido_atual integer NOT NULL DEFAULT 0;

ALTER TABLE public.restaurantes
  ADD COLUMN IF NOT EXISTS modo_operacao_cozinha text NOT NULL DEFAULT 'hibrido';

ALTER TABLE public.restaurantes
  ADD COLUMN IF NOT EXISTS formato_impressao_cozinha text NOT NULL DEFAULT '80mm';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'restaurantes_modo_operacao_cozinha_check'
  ) THEN
    ALTER TABLE public.restaurantes
      ADD CONSTRAINT restaurantes_modo_operacao_cozinha_check
      CHECK (modo_operacao_cozinha IN ('kanban', 'impressao', 'hibrido'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'restaurantes_formato_impressao_cozinha_check'
  ) THEN
    ALTER TABLE public.restaurantes
      ADD CONSTRAINT restaurantes_formato_impressao_cozinha_check
      CHECK (formato_impressao_cozinha IN ('80mm', '58mm', 'a4'));
  END IF;
END $$;

-- 2. Sequencial diário / por expediente em pedidos
ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS numero_pedido_dia integer;

CREATE INDEX IF NOT EXISTS idx_pedidos_restaurante_numero_dia
  ON public.pedidos (restaurante_id, numero_pedido_dia DESC, created_at DESC);

-- 3. Função atômica de incremento por tenant (sem colisão concorrente)
CREATE OR REPLACE FUNCTION public.proximo_numero_pedido(p_restaurante_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_novo_numero integer;
BEGIN
  UPDATE public.restaurantes
     SET sequencia_pedido_atual = COALESCE(sequencia_pedido_atual, 0) + 1
   WHERE id = p_restaurante_id
  RETURNING sequencia_pedido_atual INTO v_novo_numero;

  IF v_novo_numero IS NULL THEN
    RAISE EXCEPTION 'Restaurante % nao encontrado para gerar numero de pedido.', p_restaurante_id;
  END IF;

  RETURN v_novo_numero;
END;
$$;

REVOKE ALL ON FUNCTION public.proximo_numero_pedido(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proximo_numero_pedido(uuid) TO authenticated, service_role;
