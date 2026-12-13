-- ============================================================================
-- ComandaX — Migration 001: Schema Multi-Tenant, Trava Anti-Trote, RLS & Realtime
-- Propriedade Intelectual: Marks AI Tecnologia e Engenharia de Software Ltda
-- Compatível com Supabase PostgreSQL 15+ e Supavisor (Transaction Pooling)
-- Script 100% idempotente
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TIPOS ENUM (IDEMPOTENTES)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'plano_comandax') THEN
    CREATE TYPE public.plano_comandax AS ENUM ('start', 'pro', 'enterprise');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_assinatura') THEN
    CREATE TYPE public.status_assinatura AS ENUM ('trial', 'ativa', 'inadimplente', 'cancelada');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'role_equipe') THEN
    CREATE TYPE public.role_equipe AS ENUM ('owner', 'gerente', 'garcom', 'caixa');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_mesa') THEN
    CREATE TYPE public.status_mesa AS ENUM (
      'livre',
      'aguardando_abertura',
      'ocupada',
      'fechamento_solicitado'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_sessao_mesa') THEN
    CREATE TYPE public.status_sessao_mesa AS ENUM ('ativa', 'encerrada');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'modo_fechamento_conta') THEN
    CREATE TYPE public.modo_fechamento_conta AS ENUM ('integral', 'igualitario', 'por_itens');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'meio_pagamento_caixa') THEN
    CREATE TYPE public.meio_pagamento_caixa AS ENUM ('credito', 'debito', 'pix', 'dinheiro');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'setor_impressao') THEN
    CREATE TYPE public.setor_impressao AS ENUM ('cozinha', 'bar', 'copa');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_pedido') THEN
    CREATE TYPE public.status_pedido AS ENUM (
      'recebido',
      'em_preparo',
      'pronto',
      'entregue',
      'cancelado'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_impressao') THEN
    CREATE TYPE public.status_impressao AS ENUM ('pendente', 'impresso', 'erro');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_chamado_garcom') THEN
    CREATE TYPE public.tipo_chamado_garcom AS ENUM (
      'abertura_mesa',
      'atendimento',
      'fechamento_conta'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_chamado_garcom') THEN
    CREATE TYPE public.status_chamado_garcom AS ENUM ('pendente', 'atendido');
  END IF;
END
$$;

-- ============================================================================
-- 2. FUNÇÃO UTILITÁRIA DE UPDATED_AT
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. TABELAS — GESTÃO DE TENANTS E PLANOS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.restaurantes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL CHECK (char_length(trim(nome)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  logo_url text,
  ativo boolean NOT NULL DEFAULT true,
  plano public.plano_comandax NOT NULL DEFAULT 'start',
  limite_mesas integer NOT NULL DEFAULT 15 CHECK (
    (plano = 'start' AND limite_mesas <= 15) OR
    (plano = 'pro' AND limite_mesas <= 40) OR
    (plano = 'enterprise' AND limite_mesas <= 9999)
  ),
  ia_upsell_ativa boolean NOT NULL DEFAULT false,
  multi_impressora_ativa boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.assinaturas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  plano public.plano_comandax NOT NULL DEFAULT 'start',
  valor_mensal numeric(10, 2) NOT NULL CHECK (valor_mensal >= 0),
  status public.status_assinatura NOT NULL DEFAULT 'ativa',
  inicio_em timestamptz NOT NULL DEFAULT timezone('utc', now()),
  fim_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.equipe_usuarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.role_equipe NOT NULL DEFAULT 'garcom',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_equipe_usuarios_tenant_user UNIQUE (restaurante_id, user_id)
);

-- ============================================================================
-- 4. TABELAS — OPERAÇÃO DE SALÃO & TRAVA ANTI-TROTE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.mesas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  numero_identificador text NOT NULL CHECK (char_length(trim(numero_identificador)) > 0),
  qr_code_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  status public.status_mesa NOT NULL DEFAULT 'livre',
  sessao_atual_id uuid,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_mesas_tenant_numero UNIQUE (restaurante_id, numero_identificador)
);

CREATE TABLE IF NOT EXISTS public.sessoes_mesa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  mesa_id uuid NOT NULL REFERENCES public.mesas(id) ON DELETE CASCADE,
  aberta_por_usuario_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  aberta_em timestamptz NOT NULL DEFAULT timezone('utc', now()),
  encerrada_em timestamptz,
  status public.status_sessao_mesa NOT NULL DEFAULT 'ativa',
  modo_fechamento public.modo_fechamento_conta,
  qtd_pessoas_divisao integer CHECK (qtd_pessoas_divisao IS NULL OR qtd_pessoas_divisao > 0),
  meio_pagamento_caixa public.meio_pagamento_caixa,
  valor_total numeric(10, 2) NOT NULL DEFAULT 0 CHECK (valor_total >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- FK circular mesas.sessao_atual_id -> sessoes_mesa.id (idempotente)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_mesas_sessao_atual'
      AND conrelid = 'public.mesas'::regclass
  ) THEN
    ALTER TABLE public.mesas
      ADD CONSTRAINT fk_mesas_sessao_atual
      FOREIGN KEY (sessao_atual_id)
      REFERENCES public.sessoes_mesa(id)
      ON DELETE SET NULL;
  END IF;
END
$$;

-- Trava Anti-Trote / Concorrência: apenas 1 sessão ativa por mesa
CREATE UNIQUE INDEX IF NOT EXISTS uq_sessoes_mesa_ativa_por_mesa
  ON public.sessoes_mesa (mesa_id)
  WHERE status = 'ativa';

-- Trigger para respeitar limite_mesas contratado pelo plano
CREATE OR REPLACE FUNCTION public.enforce_limite_mesas()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_limite integer;
  v_atual integer;
BEGIN
  SELECT limite_mesas INTO v_limite
  FROM public.restaurantes
  WHERE id = NEW.restaurante_id;

  SELECT count(*) INTO v_atual
  FROM public.mesas
  WHERE restaurante_id = NEW.restaurante_id;

  IF v_atual >= v_limite THEN
    RAISE EXCEPTION 'Limite de mesas (%) atingido para o plano atual do restaurante.', v_limite
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mesas_enforce_limite ON public.mesas;
CREATE TRIGGER trg_mesas_enforce_limite
  BEFORE INSERT ON public.mesas
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_limite_mesas();

-- ============================================================================
-- 5. TABELAS — CARDÁPIO & PERSONALIZAÇÃO
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.categorias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(trim(nome)) > 0),
  descricao text,
  ordem integer NOT NULL DEFAULT 0,
  ativa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  categoria_id uuid NOT NULL REFERENCES public.categorias(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(trim(nome)) > 0),
  descricao text,
  preco numeric(10, 2) NOT NULL CHECK (preco >= 0),
  imagem_url text,
  disponivel boolean NOT NULL DEFAULT true,
  destino_impressao public.setor_impressao NOT NULL DEFAULT 'cozinha',
  tags_combinacao text[] NOT NULL DEFAULT '{}'::text[],
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.grupos_adicionais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(trim(nome)) > 0),
  min_escolhas integer NOT NULL DEFAULT 0 CHECK (min_escolhas >= 0),
  max_escolhas integer NOT NULL DEFAULT 1 CHECK (max_escolhas >= 1 AND max_escolhas >= min_escolhas),
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.itens_adicionais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  grupo_adicional_id uuid NOT NULL REFERENCES public.grupos_adicionais(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(trim(nome)) > 0),
  preco_acrescimo numeric(10, 2) NOT NULL DEFAULT 0 CHECK (preco_acrescimo >= 0),
  disponivel boolean NOT NULL DEFAULT true,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- 6. TABELAS — PEDIDOS, COMANDA & FILA DE IMPRESSÃO
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  sessao_mesa_id uuid NOT NULL REFERENCES public.sessoes_mesa(id) ON DELETE CASCADE,
  mesa_id uuid NOT NULL REFERENCES public.mesas(id) ON DELETE CASCADE,
  cliente_nome_opcional text CHECK (
    cliente_nome_opcional IS NULL OR char_length(trim(cliente_nome_opcional)) <= 60
  ),
  origem_ia_upsell boolean NOT NULL DEFAULT false,
  status public.status_pedido NOT NULL DEFAULT 'recebido',
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.pedido_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  quantidade integer NOT NULL CHECK (quantidade > 0),
  preco_unitario numeric(10, 2) NOT NULL CHECK (preco_unitario >= 0),
  adicionais_selecionados jsonb NOT NULL DEFAULT '[]'::jsonb,
  observacao_item text,
  subtotal numeric(10, 2) NOT NULL CHECK (subtotal >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.fila_impressao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
  setor_destino public.setor_impressao NOT NULL DEFAULT 'cozinha',
  payload_escpos jsonb NOT NULL,
  status public.status_impressao NOT NULL DEFAULT 'pendente',
  tentativas integer NOT NULL DEFAULT 0 CHECK (tentativas >= 0),
  erro_mensagem text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- ============================================================================
-- 7. TABELAS — CHAMADOS DE SALÃO
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.chamados_garcom (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurante_id uuid NOT NULL REFERENCES public.restaurantes(id) ON DELETE CASCADE,
  mesa_id uuid NOT NULL REFERENCES public.mesas(id) ON DELETE CASCADE,
  sessao_mesa_id uuid REFERENCES public.sessoes_mesa(id) ON DELETE SET NULL,
  tipo public.tipo_chamado_garcom NOT NULL,
  status public.status_chamado_garcom NOT NULL DEFAULT 'pendente',
  atendido_por_usuario_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  atendido_em timestamptz,
  CONSTRAINT chk_chamado_sessao_obrigatoria CHECK (
    tipo = 'abertura_mesa' OR sessao_mesa_id IS NOT NULL
  )
);

-- ============================================================================
-- 8. TRIGGERS DE UPDATED_AT (IDEMPOTENTES)
-- ============================================================================

DO $$
DECLARE
  tbl text;
  tables_with_updated_at text[] := ARRAY[
    'restaurantes',
    'assinaturas',
    'equipe_usuarios',
    'mesas',
    'sessoes_mesa',
    'categorias',
    'produtos',
    'grupos_adicionais',
    'itens_adicionais',
    'pedidos',
    'fila_impressao'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables_with_updated_at LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END
$$;

-- ============================================================================
-- 9. ÍNDICES PARA PICOS SIMULTÂNEOS (MULTI-TENANT FIRST)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_assinaturas_restaurante_status
  ON public.assinaturas (restaurante_id, status);

CREATE INDEX IF NOT EXISTS idx_equipe_usuarios_user_ativo
  ON public.equipe_usuarios (user_id, ativo);

CREATE INDEX IF NOT EXISTS idx_equipe_usuarios_restaurante_role
  ON public.equipe_usuarios (restaurante_id, role);

CREATE INDEX IF NOT EXISTS idx_mesas_restaurante_status
  ON public.mesas (restaurante_id, status);

CREATE INDEX IF NOT EXISTS idx_sessoes_mesa_restaurante_status
  ON public.sessoes_mesa (restaurante_id, status, aberta_em DESC);

CREATE INDEX IF NOT EXISTS idx_sessoes_mesa_mesa_status
  ON public.sessoes_mesa (mesa_id, status);

CREATE INDEX IF NOT EXISTS idx_categorias_restaurante_ordem
  ON public.categorias (restaurante_id, ativa, ordem);

CREATE INDEX IF NOT EXISTS idx_produtos_restaurante_categoria_disp
  ON public.produtos (restaurante_id, categoria_id, disponivel, ordem);

CREATE INDEX IF NOT EXISTS idx_produtos_tags_gin
  ON public.produtos USING gin (tags_combinacao);

CREATE INDEX IF NOT EXISTS idx_grupos_adicionais_restaurante_produto
  ON public.grupos_adicionais (restaurante_id, produto_id, ordem);

CREATE INDEX IF NOT EXISTS idx_itens_adicionais_restaurante_grupo
  ON public.itens_adicionais (restaurante_id, grupo_adicional_id, disponivel, ordem);

CREATE INDEX IF NOT EXISTS idx_pedidos_restaurante_status_created
  ON public.pedidos (restaurante_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pedidos_sessao_created
  ON public.pedidos (sessao_mesa_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pedido_itens_restaurante_pedido
  ON public.pedido_itens (restaurante_id, pedido_id);

CREATE INDEX IF NOT EXISTS idx_fila_impressao_restaurante_pendente
  ON public.fila_impressao (restaurante_id, status, created_at ASC)
  WHERE status IN ('pendente', 'erro');

CREATE INDEX IF NOT EXISTS idx_chamados_garcom_restaurante_pendente
  ON public.chamados_garcom (restaurante_id, status, created_at ASC)
  WHERE status = 'pendente';

-- ============================================================================
-- 10. FUNÇÕES AUXILIARES DE SEGURANÇA MULTI-TENANT (RLS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_user_restaurante_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT eu.restaurante_id
  FROM public.equipe_usuarios eu
  WHERE eu.user_id = auth.uid()
    AND eu.ativo = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_staff_role(allowed_roles public.role_equipe[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.equipe_usuarios eu
    WHERE eu.user_id = auth.uid()
      AND eu.ativo = true
      AND eu.role = ANY(allowed_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_sessao_mesa_ativa(
  p_sessao_id uuid,
  p_restaurante_id uuid,
  p_mesa_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.sessoes_mesa sm
    JOIN public.restaurantes r ON r.id = sm.restaurante_id
    WHERE sm.id = p_sessao_id
      AND sm.restaurante_id = p_restaurante_id
      AND sm.status = 'ativa'
      AND r.ativo = true
      AND (p_mesa_id IS NULL OR sm.mesa_id = p_mesa_id)
  );
$$;

REVOKE ALL ON FUNCTION public.get_user_restaurante_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_restaurante_id() TO authenticated;

REVOKE ALL ON FUNCTION public.has_staff_role(public.role_equipe[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_staff_role(public.role_equipe[]) TO authenticated;

REVOKE ALL ON FUNCTION public.is_sessao_mesa_ativa(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_sessao_mesa_ativa(uuid, uuid, uuid) TO anon, authenticated;

-- ============================================================================
-- 11. ATIVAÇÃO DE ROW LEVEL SECURITY EM 100% DAS TABELAS
-- ============================================================================

ALTER TABLE public.restaurantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assinaturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipe_usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mesas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessoes_mesa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produtos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grupos_adicionais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itens_adicionais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fila_impressao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chamados_garcom ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 12. POLÍTICAS RLS — STAFF AUTENTICADO vs CLIENTE NA MESA (ANON)
-- ============================================================================

-- ---- restaurantes ----
DROP POLICY IF EXISTS "staff_select_own_restaurante" ON public.restaurantes;
CREATE POLICY "staff_select_own_restaurante"
  ON public.restaurantes FOR SELECT TO authenticated
  USING (id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "staff_update_own_restaurante" ON public.restaurantes;
CREATE POLICY "staff_update_own_restaurante"
  ON public.restaurantes FOR UPDATE TO authenticated
  USING (
    id = public.get_user_restaurante_id()
    AND public.has_staff_role(ARRAY['owner', 'gerente']::public.role_equipe[])
  )
  WITH CHECK (
    id = public.get_user_restaurante_id()
    AND public.has_staff_role(ARRAY['owner', 'gerente']::public.role_equipe[])
  );

DROP POLICY IF EXISTS "anon_select_active_restaurantes" ON public.restaurantes;
CREATE POLICY "anon_select_active_restaurantes"
  ON public.restaurantes FOR SELECT TO anon
  USING (ativo = true);

-- ---- assinaturas (ZERO acesso anon) ----
DROP POLICY IF EXISTS "staff_select_own_assinaturas" ON public.assinaturas;
CREATE POLICY "staff_select_own_assinaturas"
  ON public.assinaturas FOR SELECT TO authenticated
  USING (
    restaurante_id = public.get_user_restaurante_id()
    AND public.has_staff_role(ARRAY['owner', 'gerente']::public.role_equipe[])
  );

-- ---- equipe_usuarios (ZERO acesso anon) ----
DROP POLICY IF EXISTS "staff_select_own_equipe" ON public.equipe_usuarios;
CREATE POLICY "staff_select_own_equipe"
  ON public.equipe_usuarios FOR SELECT TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "owner_manage_equipe" ON public.equipe_usuarios;
CREATE POLICY "owner_manage_equipe"
  ON public.equipe_usuarios FOR ALL TO authenticated
  USING (
    restaurante_id = public.get_user_restaurante_id()
    AND public.has_staff_role(ARRAY['owner', 'gerente']::public.role_equipe[])
  )
  WITH CHECK (
    restaurante_id = public.get_user_restaurante_id()
    AND public.has_staff_role(ARRAY['owner', 'gerente']::public.role_equipe[])
  );

-- ---- mesas ----
DROP POLICY IF EXISTS "staff_all_own_mesas" ON public.mesas;
CREATE POLICY "staff_all_own_mesas"
  ON public.mesas FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_mesas_active_restaurante" ON public.mesas;
CREATE POLICY "anon_select_mesas_active_restaurante"
  ON public.mesas FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurantes r
      WHERE r.id = mesas.restaurante_id AND r.ativo = true
    )
  );

-- ---- sessoes_mesa ----
DROP POLICY IF EXISTS "staff_all_own_sessoes_mesa" ON public.sessoes_mesa;
CREATE POLICY "staff_all_own_sessoes_mesa"
  ON public.sessoes_mesa FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_sessoes_mesa_ativas" ON public.sessoes_mesa;
CREATE POLICY "anon_select_sessoes_mesa_ativas"
  ON public.sessoes_mesa FOR SELECT TO anon
  USING (
    status = 'ativa'
    AND EXISTS (
      SELECT 1 FROM public.restaurantes r
      WHERE r.id = sessoes_mesa.restaurante_id AND r.ativo = true
    )
  );

-- ---- categorias ----
DROP POLICY IF EXISTS "staff_all_own_categorias" ON public.categorias;
CREATE POLICY "staff_all_own_categorias"
  ON public.categorias FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_categorias_ativas" ON public.categorias;
CREATE POLICY "anon_select_categorias_ativas"
  ON public.categorias FOR SELECT TO anon
  USING (
    ativa = true
    AND EXISTS (
      SELECT 1 FROM public.restaurantes r
      WHERE r.id = categorias.restaurante_id AND r.ativo = true
    )
  );

-- ---- produtos ----
DROP POLICY IF EXISTS "staff_all_own_produtos" ON public.produtos;
CREATE POLICY "staff_all_own_produtos"
  ON public.produtos FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_produtos_disponiveis" ON public.produtos;
CREATE POLICY "anon_select_produtos_disponiveis"
  ON public.produtos FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurantes r
      WHERE r.id = produtos.restaurante_id AND r.ativo = true
    )
  );

-- ---- grupos_adicionais ----
DROP POLICY IF EXISTS "staff_all_own_grupos_adicionais" ON public.grupos_adicionais;
CREATE POLICY "staff_all_own_grupos_adicionais"
  ON public.grupos_adicionais FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_grupos_adicionais" ON public.grupos_adicionais;
CREATE POLICY "anon_select_grupos_adicionais"
  ON public.grupos_adicionais FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurantes r
      WHERE r.id = grupos_adicionais.restaurante_id AND r.ativo = true
    )
  );

-- ---- itens_adicionais ----
DROP POLICY IF EXISTS "staff_all_own_itens_adicionais" ON public.itens_adicionais;
CREATE POLICY "staff_all_own_itens_adicionais"
  ON public.itens_adicionais FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_itens_adicionais" ON public.itens_adicionais;
CREATE POLICY "anon_select_itens_adicionais"
  ON public.itens_adicionais FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.restaurantes r
      WHERE r.id = itens_adicionais.restaurante_id AND r.ativo = true
    )
  );

-- ---- pedidos ----
DROP POLICY IF EXISTS "staff_all_own_pedidos" ON public.pedidos;
CREATE POLICY "staff_all_own_pedidos"
  ON public.pedidos FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_pedidos_sessao_ativa" ON public.pedidos;
CREATE POLICY "anon_select_pedidos_sessao_ativa"
  ON public.pedidos FOR SELECT TO anon
  USING (
    public.is_sessao_mesa_ativa(sessao_mesa_id, restaurante_id, mesa_id)
  );

DROP POLICY IF EXISTS "anon_insert_pedidos_sessao_ativa" ON public.pedidos;
CREATE POLICY "anon_insert_pedidos_sessao_ativa"
  ON public.pedidos FOR INSERT TO anon
  WITH CHECK (
    status = 'recebido'
    AND public.is_sessao_mesa_ativa(sessao_mesa_id, restaurante_id, mesa_id)
  );

-- ---- pedido_itens ----
DROP POLICY IF EXISTS "staff_all_own_pedido_itens" ON public.pedido_itens;
CREATE POLICY "staff_all_own_pedido_itens"
  ON public.pedido_itens FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_pedido_itens_sessao_ativa" ON public.pedido_itens;
CREATE POLICY "anon_select_pedido_itens_sessao_ativa"
  ON public.pedido_itens FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.pedidos p
      WHERE p.id = pedido_itens.pedido_id
        AND p.restaurante_id = pedido_itens.restaurante_id
        AND public.is_sessao_mesa_ativa(p.sessao_mesa_id, p.restaurante_id, p.mesa_id)
    )
  );

DROP POLICY IF EXISTS "anon_insert_pedido_itens_sessao_ativa" ON public.pedido_itens;
CREATE POLICY "anon_insert_pedido_itens_sessao_ativa"
  ON public.pedido_itens FOR INSERT TO anon
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.pedidos p
      JOIN public.produtos prod ON prod.id = pedido_itens.produto_id
      WHERE p.id = pedido_itens.pedido_id
        AND p.restaurante_id = pedido_itens.restaurante_id
        AND prod.restaurante_id = pedido_itens.restaurante_id
        AND prod.disponivel = true
        AND public.is_sessao_mesa_ativa(p.sessao_mesa_id, p.restaurante_id, p.mesa_id)
    )
  );

-- ---- fila_impressao (ZERO acesso anon) ----
DROP POLICY IF EXISTS "staff_all_own_fila_impressao" ON public.fila_impressao;
CREATE POLICY "staff_all_own_fila_impressao"
  ON public.fila_impressao FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

-- ---- chamados_garcom ----
DROP POLICY IF EXISTS "staff_all_own_chamados_garcom" ON public.chamados_garcom;
CREATE POLICY "staff_all_own_chamados_garcom"
  ON public.chamados_garcom FOR ALL TO authenticated
  USING (restaurante_id = public.get_user_restaurante_id())
  WITH CHECK (restaurante_id = public.get_user_restaurante_id());

DROP POLICY IF EXISTS "anon_select_chamados_sessao_ativa" ON public.chamados_garcom;
CREATE POLICY "anon_select_chamados_sessao_ativa"
  ON public.chamados_garcom FOR SELECT TO anon
  USING (
    (
      tipo = 'abertura_mesa'
      AND status = 'pendente'
      AND EXISTS (
        SELECT 1
        FROM public.mesas m
        JOIN public.restaurantes r ON r.id = m.restaurante_id
        WHERE m.id = chamados_garcom.mesa_id
          AND m.restaurante_id = chamados_garcom.restaurante_id
          AND r.ativo = true
      )
    )
    OR (
      sessao_mesa_id IS NOT NULL
      AND public.is_sessao_mesa_ativa(sessao_mesa_id, restaurante_id, mesa_id)
    )
  );

DROP POLICY IF EXISTS "anon_insert_chamados_controlado" ON public.chamados_garcom;
CREATE POLICY "anon_insert_chamados_controlado"
  ON public.chamados_garcom FOR INSERT TO anon
  WITH CHECK (
    status = 'pendente'
    AND (
      (
        tipo = 'abertura_mesa'
        AND sessao_mesa_id IS NULL
        AND EXISTS (
          SELECT 1
          FROM public.mesas m
          JOIN public.restaurantes r ON r.id = m.restaurante_id
          WHERE m.id = chamados_garcom.mesa_id
            AND m.restaurante_id = chamados_garcom.restaurante_id
            AND r.ativo = true
        )
      )
      OR (
        tipo IN ('atendimento', 'fechamento_conta')
        AND sessao_mesa_id IS NOT NULL
        AND public.is_sessao_mesa_ativa(sessao_mesa_id, restaurante_id, mesa_id)
      )
    )
  );

-- ============================================================================
-- 13. SUPABASE REALTIME (IDEMPOTENTE)
-- ============================================================================

ALTER TABLE public.mesas REPLICA IDENTITY FULL;
ALTER TABLE public.sessoes_mesa REPLICA IDENTITY FULL;
ALTER TABLE public.pedidos REPLICA IDENTITY FULL;
ALTER TABLE public.pedido_itens REPLICA IDENTITY FULL;
ALTER TABLE public.chamados_garcom REPLICA IDENTITY FULL;

DO $$
DECLARE
  rt_table text;
  realtime_tables text[] := ARRAY[
    'mesas',
    'sessoes_mesa',
    'pedidos',
    'pedido_itens',
    'chamados_garcom'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH rt_table IN ARRAY realtime_tables LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = rt_table
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', rt_table);
      END IF;
    END LOOP;
  END IF;
END
$$;
