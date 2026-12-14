"use server";

import type { ModoFechamentoConta } from "@/types/database.types";
import {
  chamarGarcomCore,
  criarPedidoMesaCore,
  solicitarAberturaMesaCore,
  solicitarFechamentoMesaCore,
} from "./server-mesa";
import type { ActionResult } from "./types";

interface SolicitarAberturaInput {
  restauranteId: string;
  mesaId: string;
  qrToken?: string;
  slug?: string;
}

export async function solicitarAberturaMesaAction(
  input: SolicitarAberturaInput
): Promise<ActionResult<{ chamadoId: string | null }>> {
  const result = await solicitarAberturaMesaCore({
    mesaId: input.mesaId,
    qrToken: input.qrToken,
    restauranteId: input.restauranteId,
    slug: input.slug,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  return { ok: true, data: { chamadoId: result.data.chamadoId } };
}

interface EnviarPedidoItemInput {
  produtoId: string;
  quantidade: number;
  adicionalItemIds: string[];
  observacaoItem?: string;
  origemIaUpsell?: boolean;
}

interface EnviarPedidoInput {
  restauranteId: string;
  mesaId: string;
  qrToken?: string;
  slug?: string;
  sessaoMesaId?: string | null;
  clienteNomeOpcional?: string | null;
  observacoes?: string | null;
  origemIaUpsell?: boolean;
  itens: EnviarPedidoItemInput[];
}

export async function enviarPedidoMesaAction(
  input: EnviarPedidoInput
): Promise<ActionResult<{ pedidoId: string; sessaoMesaId: string }>> {
  const result = await criarPedidoMesaCore({
    restauranteId: input.restauranteId,
    slug: input.slug,
    mesaId: input.mesaId,
    qrToken: input.qrToken,
    sessaoMesaId: input.sessaoMesaId,
    clienteNomeOpcional: input.clienteNomeOpcional,
    observacoes: input.observacoes,
    origemIaUpsell: input.origemIaUpsell,
    itens: input.itens,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  return { ok: true, data: result.data };
}

interface ChamadoSessaoInput {
  restauranteId: string;
  mesaId: string;
  sessaoMesaId: string;
}

export async function chamarGarcomAction(
  input: ChamadoSessaoInput
): Promise<ActionResult<{ chamadoId: string }>> {
  const result = await chamarGarcomCore({
    restauranteId: input.restauranteId,
    mesaId: input.mesaId,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  return { ok: true, data: { chamadoId: result.chamadoId } };
}

interface SolicitarFechamentoInput extends ChamadoSessaoInput {
  modoFechamento: ModoFechamentoConta;
  qtdPessoasDivisao?: number;
}

export async function solicitarFechamentoMesaAction(
  input: SolicitarFechamentoInput
): Promise<ActionResult<{ chamadoId: string }>> {
  const result = await solicitarFechamentoMesaCore({
    restauranteId: input.restauranteId,
    mesaId: input.mesaId,
    modoFechamento: input.modoFechamento,
    qtdPessoasDivisao: input.qtdPessoasDivisao,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  return { ok: true, data: { chamadoId: result.chamadoId } };
}
