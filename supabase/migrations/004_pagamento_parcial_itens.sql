-- ============================================================================
-- ComandaX — Migration 004: Pagamento Parcial por Itens & Auditoria de Sessão
-- Idempotente: segura para reexecução no Supabase SQL Editor
-- ============================================================================

-- 1. Controle de pagamento individual em pedido_itens
ALTER TABLE public.pedido_itens
  ADD COLUMN IF NOT EXISTS pago boolean NOT NULL DEFAULT false;

ALTER TABLE public.pedido_itens
  ADD COLUMN IF NOT EXISTS pago_em timestamptz;

ALTER TABLE public.pedido_itens
  ADD COLUMN IF NOT EXISTS pagador_nome text;

CREATE INDEX IF NOT EXISTS idx_pedido_itens_restaurante_pedido_pago
  ON public.pedido_itens (restaurante_id, pedido_id, pago);

-- 2. Solicitação pendente de fechamento/divisão em sessoes_mesa
ALTER TABLE public.sessoes_mesa
  ADD COLUMN IF NOT EXISTS solicitacao_fechamento jsonb;

-- 3. Tabela de auditoria financeira de recebimentos parciais e integrais
CREATE TABLE IF NOT EXISTS public.pagamentos_sessao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  sessao_mesa_id uuid NOT NULL REFERENCES public.sessoes_mesa(id) ON DELETE CASCADE,
  mesa_id uuid NOT NULL REFERENCES public.mesas(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('parcial_itens', 'parcial_valor', 'integral')),
  meio_pagamento public.meio_pagamento NOT NULL,
  valor_recebido numeric(10, 2) NOT NULL CHECK (valor_recebido >= 0),
  itens_pagos_ids uuid[] NOT NULL DEFAULT '{}',
  pagador_nome text,
  recebido_por_usuario_id uuid REFERENCES public.equipe_usuarios(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pagamentos_sessao_restaurante_created
  ON public.pagamentos_sessao (restaurante_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pagamentos_sessao_sessao
  ON public.pagamentos_sessao (restaurante_id, sessao_mesa_id);

ALTER TABLE public.pagamentos_sessao ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_all_own_pagamentos_sessao" ON public.pagamentos_sessao;
CREATE POLICY "staff_all_own_pagamentos_sessao"
  ON public.pagamentos_sessao
  FOR ALL
  TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'pagamentos_sessao'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pagamentos_sessao;
  END IF;
END $$;
