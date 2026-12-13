-- ============================================================================
-- ComandaX — Migration 002: Enfileiramento Automático ESC/POS (SECURITY DEFINER)
-- Garante que pedidos feitos por clientes anônimos na mesa entrem na
-- `fila_impressao` sem jamais abrir permissão de escrita em `fila_impressao` para `anon`.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enqueue_escpos_on_pedido_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mesa_numero text;
  v_cliente_nome text;
  v_pedido_created_at timestamptz;
  v_produto_nome text;
  v_setor public.setor_impressao;
  v_adicionais jsonb;
BEGIN
  SELECT m.numero_identificador, p.cliente_nome_opcional, p.created_at
    INTO v_mesa_numero, v_cliente_nome, v_pedido_created_at
  FROM public.pedidos p
  JOIN public.mesas m ON m.id = p.mesa_id
  WHERE p.id = NEW.pedido_id
    AND p.restaurante_id = NEW.restaurante_id;

  SELECT prod.nome, prod.destino_impressao
    INTO v_produto_nome, v_setor
  FROM public.produtos prod
  WHERE prod.id = NEW.produto_id
    AND prod.restaurante_id = NEW.restaurante_id;

  SELECT COALESCE(
    jsonb_agg(elem->>'nome'),
    '[]'::jsonb
  )
    INTO v_adicionais
  FROM jsonb_array_elements(COALESCE(NEW.adicionais_selecionados, '[]'::jsonb)) elem;

  INSERT INTO public.fila_impressao (
    restaurante_id,
    pedido_id,
    setor_destino,
    payload_escpos,
    status
  ) VALUES (
    NEW.restaurante_id,
    NEW.pedido_id,
    COALESCE(v_setor, 'cozinha'::public.setor_impressao),
    jsonb_build_object(
      'mesa', COALESCE(v_mesa_numero, '—'),
      'horario', COALESCE(v_pedido_created_at, timezone('utc', now())),
      'clienteNome', v_cliente_nome,
      'setor', COALESCE(v_setor, 'cozinha'::public.setor_impressao),
      'itens', jsonb_build_array(
        jsonb_build_object(
          'quantidade', NEW.quantidade,
          'nome', COALESCE(v_produto_nome, 'Item'),
          'adicionais', v_adicionais,
          'observacao', NEW.observacao_item
        )
      )
    ),
    'pendente'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pedido_itens_enqueue_escpos ON public.pedido_itens;
CREATE TRIGGER trg_pedido_itens_enqueue_escpos
  AFTER INSERT ON public.pedido_itens
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_escpos_on_pedido_item();
