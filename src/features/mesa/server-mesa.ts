import "server-only";

import { getAuthenticatedStaffContext } from "@/features/painel/data";
import { resolveEquipeUsuarioIdForRestaurante } from "@/features/painel/server-fechar-mesa";
import { canOperateSalao } from "@/lib/rbac";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Json, ModoFechamentoConta, SetorImpressao } from "@/types/database.types";
import { sanitizeFirstName } from "./format";
import type { AdicionalSelecionado, MesaPublica, SessaoMesaPublica } from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface MesaLookupParams {
  mesaId?: string | null;
  qrToken?: string | null;
  restauranteId?: string | null;
  slug?: string | null;
}

interface MesaResolvida extends MesaPublica {
  ativa: boolean;
}

function normalizeText(value: string | null | undefined): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
}

export async function resolverMesaAtiva(
  params: MesaLookupParams
): Promise<MesaResolvida | null> {
  const admin = createAdminSupabaseClient();

  const mesaId = normalizeText(params.mesaId);
  const qrToken = normalizeText(params.qrToken);
  const restauranteIdParam = normalizeText(params.restauranteId);
  const slugParam = normalizeText(params.slug).toLowerCase();

  let targetRestauranteId: string | null = null;

  if (restauranteIdParam && UUID_REGEX.test(restauranteIdParam)) {
    const { data: rest } = await admin
      .from("restaurantes")
      .select("id")
      .eq("id", restauranteIdParam)
      .eq("ativo", true)
      .maybeSingle();
    if (rest?.id) {
      targetRestauranteId = rest.id;
    }
  }

  if (!targetRestauranteId && slugParam) {
    const { data: rest } = await admin
      .from("restaurantes")
      .select("id")
      .eq("slug", slugParam)
      .eq("ativo", true)
      .maybeSingle();
    if (rest?.id) {
      targetRestauranteId = rest.id;
    }
  }

  const selectCols =
    "id, restaurante_id, numero_identificador, qr_code_token, status, sessao_atual_id, ativa";

  if (mesaId && UUID_REGEX.test(mesaId)) {
    let query = admin
      .from("mesas")
      .select(selectCols)
      .eq("id", mesaId)
      .eq("ativa", true);

    if (targetRestauranteId) {
      query = query.eq("restaurante_id", targetRestauranteId);
    }

    const { data: byId } = await query.maybeSingle();
    if (byId) {
      return byId;
    }
  }

  if (qrToken) {
    let query = admin
      .from("mesas")
      .select(selectCols)
      .eq("qr_code_token", qrToken)
      .eq("ativa", true);

    if (targetRestauranteId) {
      query = query.eq("restaurante_id", targetRestauranteId);
    }

    const { data: byToken } = await query.maybeSingle();
    if (byToken) {
      return byToken;
    }

    if (UUID_REGEX.test(qrToken)) {
      let fallbackQuery = admin
        .from("mesas")
        .select(selectCols)
        .eq("id", qrToken)
        .eq("ativa", true);

      if (targetRestauranteId) {
        fallbackQuery = fallbackQuery.eq("restaurante_id", targetRestauranteId);
      }

      const { data: byTokenAsId } = await fallbackQuery.maybeSingle();
      if (byTokenAsId) {
        return byTokenAsId;
      }
    }
  }

  return null;
}

async function resolverSessaoAtivaSincronizada(
  mesa: MesaResolvida
): Promise<SessaoMesaPublica | null> {
  const admin = createAdminSupabaseClient();

  const { data: sessaoAtiva } = await admin
    .from("sessoes_mesa")
    .select(
      "id, restaurante_id, mesa_id, status, aberta_em, modo_fechamento, qtd_pessoas_divisao, valor_total"
    )
    .eq("mesa_id", mesa.id)
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("status", "ativa")
    .order("aberta_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!sessaoAtiva) {
    return null;
  }

  const expectedStatus =
    mesa.status === "fechamento_solicitado" ? "fechamento_solicitado" : "ocupada";

  if (
    mesa.sessao_atual_id !== sessaoAtiva.id ||
    (mesa.status !== "ocupada" && mesa.status !== "fechamento_solicitado")
  ) {
    await admin
      .from("mesas")
      .update({
        sessao_atual_id: sessaoAtiva.id,
        status: expectedStatus,
      })
      .eq("id", mesa.id)
      .eq("restaurante_id", mesa.restaurante_id);
  }

  return {
    ...sessaoAtiva,
    valor_total: Number(sessaoAtiva.valor_total),
  };
}

export async function solicitarAberturaMesaCore(
  params: MesaLookupParams
): Promise<
  | {
      ok: true;
      data: {
        chamadoId: string | null;
        mesaStatus: MesaPublica["status"];
        sessaoAtualId: string | null;
      };
    }
  | { ok: false; statusCode: number; error: string }
> {
  const mesa = await resolverMesaAtiva(params);

  if (!mesa) {
    return {
      ok: false,
      statusCode: 404,
      error: "Mesa não encontrada para este restaurante.",
    };
  }

  const sessaoSincronizada = await resolverSessaoAtivaSincronizada(mesa);
  if (sessaoSincronizada) {
    return {
      ok: true,
      data: {
        chamadoId: null,
        mesaStatus:
          mesa.status === "fechamento_solicitado"
            ? "fechamento_solicitado"
            : "ocupada",
        sessaoAtualId: sessaoSincronizada.id,
      },
    };
  }

  const admin = createAdminSupabaseClient();

  const { data: existente } = await admin
    .from("chamados_garcom")
    .select("id")
    .eq("mesa_id", mesa.id)
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("tipo", "abertura_mesa")
    .eq("status", "pendente")
    .limit(1)
    .maybeSingle();

  let chamadoId = existente?.id ?? null;

  if (!chamadoId) {
    const { data: chamado, error: insertError } = await admin
      .from("chamados_garcom")
      .insert({
        restaurante_id: mesa.restaurante_id,
        mesa_id: mesa.id,
        sessao_mesa_id: null,
        tipo: "abertura_mesa",
        status: "pendente",
      })
      .select("id")
      .single();

    if (insertError || !chamado) {
      console.error("[SOLICITAR ABERTURA MESA ERROR]", insertError);
      return {
        ok: false,
        statusCode: 500,
        error: "Não foi possível solicitar abertura agora. Tente novamente.",
      };
    }
    chamadoId = chamado.id;
  }

  if (mesa.status === "livre") {
    const { error: updateError } = await admin
      .from("mesas")
      .update({ status: "aguardando_abertura" })
      .eq("id", mesa.id)
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("status", "livre");

    if (updateError) {
      console.error("[SOLICITAR ABERTURA MESA UPDATE ERROR]", updateError);
    }
  }

  return {
    ok: true,
    data: {
      chamadoId,
      mesaStatus:
        mesa.status === "livre" ? "aguardando_abertura" : mesa.status,
      sessaoAtualId: mesa.sessao_atual_id,
    },
  };
}

export interface MigracaoMesaInfo {
  novaMesaId: string;
  novaMesaNumero: string;
  novaMesaQrToken: string;
  slug: string;
}

export async function obterStatusMesaCore(
  params: MesaLookupParams & { sessaoIdAtual?: string | null }
): Promise<{
  mesa: MesaPublica;
  sessaoAtiva: SessaoMesaPublica | null;
  aberturaSolicitada: boolean;
  totalPagoParcialValor: number;
  migracaoMesa: MigracaoMesaInfo | null;
} | null> {
  const mesa = await resolverMesaAtiva(params);
  if (!mesa) {
    return null;
  }

  const admin = createAdminSupabaseClient();
  const sessaoAtiva = await resolverSessaoAtivaSincronizada(mesa);

  let migracaoMesa: MigracaoMesaInfo | null = null;
  if (!sessaoAtiva && params.sessaoIdAtual && UUID_REGEX.test(params.sessaoIdAtual)) {
    const { data: sessaoMigrada } = await admin
      .from("sessoes_mesa")
      .select("id, mesa_id, status")
      .eq("id", params.sessaoIdAtual)
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("status", "ativa")
      .maybeSingle();

    if (sessaoMigrada && sessaoMigrada.mesa_id !== mesa.id) {
      const [{ data: novaMesa }, { data: rest }] = await Promise.all([
        admin
          .from("mesas")
          .select("id, numero_identificador, qr_code_token, ativa")
          .eq("id", sessaoMigrada.mesa_id)
          .eq("restaurante_id", mesa.restaurante_id)
          .maybeSingle(),
        admin
          .from("restaurantes")
          .select("slug")
          .eq("id", mesa.restaurante_id)
          .maybeSingle(),
      ]);

      if (novaMesa?.ativa && rest?.slug) {
        migracaoMesa = {
          novaMesaId: novaMesa.id,
          novaMesaNumero: novaMesa.numero_identificador,
          novaMesaQrToken: novaMesa.qr_code_token,
          slug: rest.slug,
        };
      }
    }
  }

  const statusAtualizado: MesaPublica["status"] = sessaoAtiva
    ? mesa.status === "fechamento_solicitado"
      ? "fechamento_solicitado"
      : "ocupada"
    : mesa.status === "ocupada" || mesa.status === "fechamento_solicitado"
      ? "livre"
      : mesa.status;

  const sessaoAtualIdAtualizada = sessaoAtiva ? sessaoAtiva.id : null;

  let aberturaSolicitada = statusAtualizado === "aguardando_abertura";
  if (!sessaoAtiva && !aberturaSolicitada) {
    const { data: chamadoAbertura } = await admin
      .from("chamados_garcom")
      .select("id")
      .eq("mesa_id", mesa.id)
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("tipo", "abertura_mesa")
      .eq("status", "pendente")
      .limit(1)
      .maybeSingle();

    aberturaSolicitada = Boolean(chamadoAbertura);
  }

  let totalPagoParcialValor = 0;
  if (sessaoAtiva) {
    const { data: pagValorRows, error: pagValorErr } = await admin
      .from("pagamentos_sessao")
      .select("valor_recebido")
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("sessao_mesa_id", sessaoAtiva.id)
      .eq("tipo", "parcial_valor");

    if (!pagValorErr && pagValorRows) {
      totalPagoParcialValor = Number(
        pagValorRows
          .reduce((acc, r) => acc + Number(r.valor_recebido ?? 0), 0)
          .toFixed(2)
      );
    }
  }

  return {
    mesa: {
      id: mesa.id,
      restaurante_id: mesa.restaurante_id,
      numero_identificador: mesa.numero_identificador,
      qr_code_token: mesa.qr_code_token,
      status: statusAtualizado,
      sessao_atual_id: sessaoAtualIdAtualizada,
    },
    sessaoAtiva,
    aberturaSolicitada,
    totalPagoParcialValor,
    migracaoMesa,
  };
}

export interface CriarPedidoItemInput {
  produtoId: string;
  quantidade: number;
  adicionalItemIds?: string[];
  observacaoItem?: string;
  origemIaUpsell?: boolean;
}

export interface CriarPedidoMesaInput extends MesaLookupParams {
  sessaoMesaId?: string | null;
  clienteNomeOpcional?: string | null;
  observacoes?: string | null;
  origemIaUpsell?: boolean;
  modoGarcom?: boolean;
  itens: CriarPedidoItemInput[];
}

export async function criarPedidoMesaCore(
  input: CriarPedidoMesaInput
): Promise<
  | {
      ok: true;
      data: { pedidoId: string; sessaoMesaId: string; numeroPedidoDia: number };
    }
  | { ok: false; statusCode: number; error: string }
> {
  if (!Array.isArray(input.itens) || input.itens.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error: "Adicione ao menos um item ao pedido.",
    };
  }

  const mesa = await resolverMesaAtiva({
    mesaId: input.mesaId,
    qrToken: input.qrToken,
    restauranteId: input.restauranteId,
    slug: input.slug,
  });

  if (!mesa) {
    return {
      ok: false,
      statusCode: 404,
      error: "Mesa não encontrada para este restaurante.",
    };
  }

  const sessaoAtiva = await resolverSessaoAtivaSincronizada(mesa);
  if (
    !sessaoAtiva ||
    (mesa.status !== "ocupada" &&
      mesa.status !== "fechamento_solicitado" &&
      !sessaoAtiva.id)
  ) {
    return {
      ok: false,
      statusCode: 409,
      error: "Sessão da mesa inativa ou encerrada. Chame o garçom.",
    };
  }

  const admin = createAdminSupabaseClient();

  let lancadoPorGarcomId: string | null = null;
  if (input.modoGarcom) {
    const staff = await getAuthenticatedStaffContext();
    if (!staff) {
      return {
        ok: false,
        statusCode: 401,
        error: "Sessão de staff não autenticada para lançamento assistido.",
      };
    }
    if (!staff.isMaster && staff.restauranteId !== mesa.restaurante_id) {
      return {
        ok: false,
        statusCode: 403,
        error: "Acesso negado para lançar pedido neste restaurante.",
      };
    }
    if (!canOperateSalao(staff.role, staff.email)) {
      return {
        ok: false,
        statusCode: 403,
        error: "Perfil Caixa não pode lançar pedidos assistidos no salão.",
      };
    }
    lancadoPorGarcomId =
      mesa.restaurante_id === staff.restauranteId
        ? (staff.equipeUsuarioId ??
          (await resolveEquipeUsuarioIdForRestaurante(
            staff.userId,
            mesa.restaurante_id
          )))
        : await resolveEquipeUsuarioIdForRestaurante(
            staff.userId,
            mesa.restaurante_id
          );
  }

  const produtoIds = [...new Set(input.itens.map((i) => i.produtoId))];
  const { data: produtosRows, error: prodError } = await admin
    .from("produtos")
    .select("id, nome, preco, disponivel, setor_impressao")
    .eq("restaurante_id", mesa.restaurante_id)
    .in("id", produtoIds);

  if (prodError || !produtosRows?.length) {
    return {
      ok: false,
      statusCode: 400,
      error: "Erro ao validar itens do cardápio.",
    };
  }

  const produtoMap = new Map(produtosRows.map((p) => [p.id, p]));

  const allAdicionalIds = [
    ...new Set(input.itens.flatMap((i) => i.adicionalItemIds ?? [])),
  ];

  const adicionalMap = new Map<
    string,
    { id: string; nome: string; preco_adicional: number; grupo_id: string }
  >();

  if (allAdicionalIds.length > 0) {
    const { data: adicionaisRows } = await admin
      .from("itens_adicionais")
      .select("id, nome, preco_adicional, grupo_id, disponivel")
      .eq("restaurante_id", mesa.restaurante_id)
      .in("id", allAdicionalIds)
      .eq("disponivel", true);

    for (const row of adicionaisRows ?? []) {
      adicionalMap.set(row.id, {
        id: row.id,
        nome: row.nome,
        preco_adicional: Number(row.preco_adicional),
        grupo_id: row.grupo_id,
      });
    }
  }

  const itensValidados: Array<{
    produto_id: string;
    nome_produto_snapshot: string;
    quantidade: number;
    preco_unitario: number;
    preco_adicionais: number;
    adicionais_selecionados: Json;
    observacao: string | null;
    origem_ia_upsell: boolean;
    subtotal: number;
  }> = [];

  const itensPorSetor = new Map<
    SetorImpressao,
    Array<{
      quantidade: number;
      nome: string;
      adicionais: string[];
      observacao: string | null;
    }>
  >();

  let totalPedido = 0;

  for (const item of input.itens) {
    const produto = produtoMap.get(item.produtoId);
    if (!produto || !produto.disponivel) {
      return {
        ok: false,
        statusCode: 409,
        error: `O item "${produto?.nome ?? "selecionado"}" está indisponível no momento.`,
      };
    }

    const quantidade = Math.max(1, Math.min(50, Math.floor(item.quantidade)));
    const adicionaisSelecionados: AdicionalSelecionado[] = [];
    const nomesAdicionais: string[] = [];
    let somaAdicionais = 0;

    for (const addId of item.adicionalItemIds ?? []) {
      const add = adicionalMap.get(addId);
      if (add) {
        somaAdicionais += add.preco_adicional;
        nomesAdicionais.push(add.nome);
        adicionaisSelecionados.push({
          grupo_id: add.grupo_id,
          grupo_nome: "",
          item_id: add.id,
          nome: add.nome,
          preco_adicional: add.preco_adicional,
        });
      }
    }

    const precoBase = Number(produto.preco);
    const precoUnitario = precoBase + somaAdicionais;
    const subtotal = Number((precoUnitario * quantidade).toFixed(2));
    totalPedido += subtotal;
    const observacao = item.observacaoItem?.trim().slice(0, 200) || null;

    itensValidados.push({
      produto_id: produto.id,
      nome_produto_snapshot: produto.nome,
      quantidade,
      preco_unitario: Number(precoBase.toFixed(2)),
      preco_adicionais: Number(somaAdicionais.toFixed(2)),
      adicionais_selecionados: adicionaisSelecionados as unknown as Json,
      observacao,
      origem_ia_upsell: Boolean(item.origemIaUpsell ?? input.origemIaUpsell),
      subtotal,
    });

    const setorList = itensPorSetor.get(produto.setor_impressao) ?? [];
    setorList.push({
      quantidade,
      nome: produto.nome,
      adicionais: nomesAdicionais,
      observacao,
    });
    itensPorSetor.set(produto.setor_impressao, setorList);
  }

  const clienteNome = sanitizeFirstName(input.clienteNomeOpcional);
  const observacaoGeral = input.observacoes?.trim().slice(0, 250) || null;

  let numeroPedidoDiaGerado: number | null = null;
  const { data: rpcNumero, error: rpcNumeroErr } = await admin.rpc(
    "proximo_numero_pedido",
    { p_restaurante_id: mesa.restaurante_id }
  );
  if (!rpcNumeroErr && typeof rpcNumero === "number" && rpcNumero > 0) {
    numeroPedidoDiaGerado = rpcNumero;
  }

  let pedido: {
    id: string;
    created_at: string;
    numero_sequencial?: number;
    numero_pedido_dia?: number | null;
  } | null = null;
  let pedidoError: { message: string } | null = null;

  if (numeroPedidoDiaGerado !== null) {
    const res = await admin
      .from("pedidos")
      .insert({
        restaurante_id: mesa.restaurante_id,
        sessao_mesa_id: sessaoAtiva.id,
        mesa_id: mesa.id,
        lancado_por_garcom_id: lancadoPorGarcomId,
        cliente_nome_opcional: clienteNome,
        status: "recebido",
        valor_total: Number(totalPedido.toFixed(2)),
        observacao_geral: observacaoGeral,
        numero_pedido_dia: numeroPedidoDiaGerado,
      })
      .select("id, created_at, numero_sequencial, numero_pedido_dia")
      .single();
    pedido = res.data;
    pedidoError = res.error;
  } else {
    const res = await admin
      .from("pedidos")
      .insert({
        restaurante_id: mesa.restaurante_id,
        sessao_mesa_id: sessaoAtiva.id,
        mesa_id: mesa.id,
        lancado_por_garcom_id: lancadoPorGarcomId,
        cliente_nome_opcional: clienteNome,
        status: "recebido",
        valor_total: Number(totalPedido.toFixed(2)),
        observacao_geral: observacaoGeral,
      })
      .select("id, created_at, numero_sequencial")
      .single();
    pedido = res.data;
    pedidoError = res.error;
  }

  if (pedidoError || !pedido) {
    console.error("[CRIAR PEDIDO MESA ERROR]", pedidoError);
    return {
      ok: false,
      statusCode: 500,
      error: "Não foi possível enviar seu pedido. Tente novamente.",
    };
  }

  const numeroPedidoFinal =
    pedido.numero_pedido_dia ??
    numeroPedidoDiaGerado ??
    pedido.numero_sequencial ??
    1;

  const { error: itensError } = await admin.from("pedido_itens").insert(
    itensValidados.map((item) => ({
      restaurante_id: mesa.restaurante_id,
      pedido_id: pedido.id,
      ...item,
    }))
  );

  if (itensError) {
    console.error("[CRIAR PEDIDO ITENS ERROR]", itensError);
    return {
      ok: false,
      statusCode: 500,
      error: "Pedido criado, mas houve erro ao registrar os itens.",
    };
  }

  // Insere na fila ESC/POS caso nenhum trigger do banco já tenha enfileirado.
  const { data: filaExistente } = await admin
    .from("fila_impressao")
    .select("id")
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("pedido_id", pedido.id)
    .limit(1);

  if (!filaExistente?.length && itensPorSetor.size > 0) {
    const jobs = [...itensPorSetor.entries()].map(([setor, itensSetor]) => ({
      restaurante_id: mesa.restaurante_id,
      pedido_id: pedido.id,
      setor_destino: setor,
      status: "pendente" as const,
      payload_escpos: {
        mesa: mesa.numero_identificador,
        numeroPedidoDia: numeroPedidoFinal,
        horario: pedido.created_at,
        clienteNome,
        setor,
        observacaoGeral,
        itens: itensSetor,
      } as unknown as Json,
    }));

    const { error: filaError } = await admin.from("fila_impressao").insert(jobs);
    if (filaError) {
      console.error("[FILA IMPRESSAO INSERT ERROR]", filaError);
    }
  }

  return {
    ok: true,
    data: {
      pedidoId: pedido.id,
      sessaoMesaId: sessaoAtiva.id,
      numeroPedidoDia: numeroPedidoFinal,
    },
  };
}

export async function chamarGarcomCore(params: {
  restauranteId: string;
  mesaId: string;
}): Promise<{ ok: true; chamadoId: string } | { ok: false; error: string }> {
  const mesa = await resolverMesaAtiva({
    mesaId: params.mesaId,
    restauranteId: params.restauranteId,
  });
  if (!mesa) {
    return { ok: false, error: "Mesa não encontrada." };
  }

  const sessaoAtiva = await resolverSessaoAtivaSincronizada(mesa);
  if (!sessaoAtiva) {
    return { ok: false, error: "Sessão da mesa não está ativa." };
  }

  const admin = createAdminSupabaseClient();
  const { data: chamado, error } = await admin
    .from("chamados_garcom")
    .insert({
      restaurante_id: mesa.restaurante_id,
      mesa_id: mesa.id,
      sessao_mesa_id: sessaoAtiva.id,
      tipo: "atendimento",
      status: "pendente",
    })
    .select("id")
    .single();

  if (error || !chamado) {
    return { ok: false, error: "Não foi possível chamar o garçom agora." };
  }

  return { ok: true, chamadoId: chamado.id };
}

export async function listarMesasLivresCore(params: {
  restauranteId?: string | null;
  slug?: string | null;
  excludeMesaId?: string | null;
}): Promise<Array<{ id: string; numero_identificador: string }>> {
  const admin = createAdminSupabaseClient();
  const restauranteIdParam = normalizeText(params.restauranteId);
  const slugParam = normalizeText(params.slug).toLowerCase();

  let targetRestauranteId: string | null = null;
  if (restauranteIdParam && UUID_REGEX.test(restauranteIdParam)) {
    targetRestauranteId = restauranteIdParam;
  } else if (slugParam) {
    const { data: rest } = await admin
      .from("restaurantes")
      .select("id")
      .eq("slug", slugParam)
      .eq("ativo", true)
      .maybeSingle();
    targetRestauranteId = rest?.id ?? null;
  }

  if (!targetRestauranteId) return [];

  let query = admin
    .from("mesas")
    .select("id, numero_identificador")
    .eq("restaurante_id", targetRestauranteId)
    .eq("ativa", true)
    .eq("status", "livre")
    .order("numero_identificador", { ascending: true });

  if (params.excludeMesaId && UUID_REGEX.test(params.excludeMesaId)) {
    query = query.neq("id", params.excludeMesaId);
  }

  const { data } = await query;
  return data ?? [];
}

export async function solicitarTrocaMesaCore(params: {
  restauranteId?: string | null;
  slug?: string | null;
  mesaId?: string | null;
  qrToken?: string | null;
  mesaDestinoId: string;
}): Promise<
  | {
      ok: true;
      data: { chamadoId: string; mesaDestinoNumero: string };
    }
  | { ok: false; statusCode: number; error: string }
> {
  if (!UUID_REGEX.test(params.mesaDestinoId)) {
    return {
      ok: false,
      statusCode: 400,
      error: "Mesa de destino inválida.",
    };
  }

  const mesa = await resolverMesaAtiva({
    mesaId: params.mesaId,
    qrToken: params.qrToken,
    restauranteId: params.restauranteId,
    slug: params.slug,
  });
  if (!mesa) {
    return { ok: false, statusCode: 404, error: "Mesa atual não encontrada." };
  }

  const sessaoAtiva = await resolverSessaoAtivaSincronizada(mesa);
  if (!sessaoAtiva) {
    return {
      ok: false,
      statusCode: 409,
      error: "A sessão da mesa precisa estar ativa para solicitar troca.",
    };
  }

  if (params.mesaDestinoId === mesa.id) {
    return {
      ok: false,
      statusCode: 400,
      error: "Escolha uma mesa diferente da mesa atual.",
    };
  }

  const admin = createAdminSupabaseClient();

  const { data: mesaDestino } = await admin
    .from("mesas")
    .select("id, restaurante_id, numero_identificador, status, ativa")
    .eq("id", params.mesaDestinoId)
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("ativa", true)
    .maybeSingle();

  if (!mesaDestino || mesaDestino.status !== "livre") {
    return {
      ok: false,
      statusCode: 409,
      error: "A mesa escolhida não está mais livre. Escolha outra mesa.",
    };
  }

  const { data: existente } = await admin
    .from("chamados_garcom")
    .select("id")
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("mesa_id", mesa.id)
    .eq("tipo", "troca_mesa")
    .eq("status", "pendente")
    .limit(1)
    .maybeSingle();

  if (existente?.id) {
    const { error: updateErr } = await admin
      .from("chamados_garcom")
      .update({
        mesa_destino_id: mesaDestino.id,
        sessao_mesa_id: sessaoAtiva.id,
      })
      .eq("id", existente.id)
      .eq("restaurante_id", mesa.restaurante_id);

    if (updateErr) {
      console.error("[SOLICITAR TROCA UPDATE ERROR]", updateErr);
      return {
        ok: false,
        statusCode: 500,
        error:
          "Não foi possível atualizar a solicitação de troca. Execute a migration 006_troca_mesa_cancelamento.sql se ainda não aplicada.",
      };
    }

    return {
      ok: true,
      data: {
        chamadoId: existente.id,
        mesaDestinoNumero: mesaDestino.numero_identificador,
      },
    };
  }

  const { data: chamado, error: insertErr } = await admin
    .from("chamados_garcom")
    .insert({
      restaurante_id: mesa.restaurante_id,
      mesa_id: mesa.id,
      mesa_destino_id: mesaDestino.id,
      sessao_mesa_id: sessaoAtiva.id,
      tipo: "troca_mesa",
      status: "pendente",
    })
    .select("id")
    .single();

  if (insertErr || !chamado) {
    console.error("[SOLICITAR TROCA INSERT ERROR]", insertErr);
    const msg = insertErr?.message ?? "";
    if (msg.includes("troca_mesa") || msg.includes("mesa_destino_id")) {
      return {
        ok: false,
        statusCode: 409,
        error:
          "Execute a migration 006_troca_mesa_cancelamento.sql no Supabase para habilitar solicitação de troca de mesa.",
      };
    }
    return {
      ok: false,
      statusCode: 500,
      error: "Não foi possível solicitar troca de mesa agora.",
    };
  }

  return {
    ok: true,
    data: {
      chamadoId: chamado.id,
      mesaDestinoNumero: mesaDestino.numero_identificador,
    },
  };
}

export async function solicitarFechamentoMesaCore(params: {
  restauranteId?: string | null;
  slug?: string | null;
  mesaId?: string | null;
  qrToken?: string | null;
  modoFechamento: ModoFechamentoConta;
  qtdPessoasDivisao?: number;
  itensIds?: string[];
  valorItensSelecionados?: number;
  valorSolicitado?: number;
  pagadorNome?: string | null;
}): Promise<{ ok: true; chamadoId: string } | { ok: false; error: string }> {
  const mesa = await resolverMesaAtiva({
    mesaId: params.mesaId,
    qrToken: params.qrToken,
    restauranteId: params.restauranteId,
    slug: params.slug,
  });
  if (!mesa) {
    return { ok: false, error: "Mesa não encontrada." };
  }

  const sessaoAtiva = await resolverSessaoAtivaSincronizada(mesa);
  if (!sessaoAtiva) {
    return { ok: false, error: "Sessão da mesa não está ativa." };
  }

  const admin = createAdminSupabaseClient();
  const { data: chamado, error } = await admin
    .from("chamados_garcom")
    .insert({
      restaurante_id: mesa.restaurante_id,
      mesa_id: mesa.id,
      sessao_mesa_id: sessaoAtiva.id,
      tipo: "fechamento_conta",
      status: "pendente",
    })
    .select("id")
    .single();

  if (error || !chamado) {
    return {
      ok: false,
      error: "Não foi possível notificar o caixa agora. Tente novamente.",
    };
  }

  const pagadorNomeLimpo = sanitizeFirstName(params.pagadorNome);
  const solicitacaoJson = {
    modo: params.modoFechamento,
    itens_ids: Array.isArray(params.itensIds) ? params.itensIds : [],
    qtd_pessoas: params.qtdPessoasDivisao ?? undefined,
    valor_itens_selecionados:
      params.valorItensSelecionados != null
        ? Number(params.valorItensSelecionados.toFixed(2))
        : undefined,
    valor_solicitado: Number((params.valorSolicitado ?? 0).toFixed(2)),
    pagador_nome: pagadorNomeLimpo,
    solicitado_em: new Date().toISOString(),
  };

  await admin
    .from("mesas")
    .update({ status: "fechamento_solicitado" })
    .eq("id", mesa.id)
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("status", "ocupada");

  const { error: sessaoUpdateErr } = await admin
    .from("sessoes_mesa")
    .update({
      modo_fechamento: params.modoFechamento,
      qtd_pessoas_divisao: params.qtdPessoasDivisao ?? null,
      itens_selecionados_fechamento: solicitacaoJson as unknown as Json,
      solicitacao_fechamento: solicitacaoJson as unknown as Json,
    })
    .eq("id", sessaoAtiva.id)
    .eq("restaurante_id", mesa.restaurante_id)
    .eq("status", "ativa");

  if (sessaoUpdateErr) {
    // Fallback caso a migration 004 (coluna solicitacao_fechamento) ainda não tenha sido aplicada.
    await admin
      .from("sessoes_mesa")
      .update({
        modo_fechamento: params.modoFechamento,
        qtd_pessoas_divisao: params.qtdPessoasDivisao ?? null,
        itens_selecionados_fechamento: solicitacaoJson as unknown as Json,
      })
      .eq("id", sessaoAtiva.id)
      .eq("restaurante_id", mesa.restaurante_id)
      .eq("status", "ativa");
  }

  return { ok: true, chamadoId: chamado.id };
}
