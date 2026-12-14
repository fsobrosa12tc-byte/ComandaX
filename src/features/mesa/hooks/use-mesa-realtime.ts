"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/types/database.types";
import type {
  AdicionalSelecionado,
  FechamentoBroadcastPayload,
  MesaPublica,
  PedidoComItens,
  PedidoItemComProduto,
  ProdutoComAdicionais,
  SessaoMesaPublica,
} from "../types";

function parseAdicionaisClient(raw: Json): AdicionalSelecionado[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is Record<string, Json> =>
        Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
    )
    .map((entry) => ({
      grupo_id: typeof entry.grupo_id === "string" ? entry.grupo_id : "",
      grupo_nome: typeof entry.grupo_nome === "string" ? entry.grupo_nome : "",
      item_id: typeof entry.item_id === "string" ? entry.item_id : "",
      nome: typeof entry.nome === "string" ? entry.nome : "",
      preco_adicional:
        typeof entry.preco_adicional === "number"
          ? entry.preco_adicional
          : typeof entry.preco_acrescimo === "number"
            ? entry.preco_acrescimo
            : 0,
    }));
}

interface MigracaoMesaInfo {
  novaMesaId: string;
  novaMesaNumero: string;
  novaMesaQrToken: string;
  slug: string;
}

interface UseMesaRealtimeParams {
  restauranteId: string;
  initialMesa: MesaPublica;
  initialSessao: SessaoMesaPublica | null;
  initialAberturaSolicitada: boolean;
  initialTotalPagoParcialValor?: number;
  initialProdutos: ProdutoComAdicionais[];
  initialPedidos: PedidoComItens[];
  onSessaoEncerrada?: () => void;
  onMesaMigrada?: (info: MigracaoMesaInfo) => void;
}

export function useMesaRealtime({
  restauranteId,
  initialMesa,
  initialSessao,
  initialAberturaSolicitada,
  initialTotalPagoParcialValor = 0,
  initialProdutos,
  initialPedidos,
  onSessaoEncerrada,
  onMesaMigrada,
}: UseMesaRealtimeParams) {
  const [mesa, setMesa] = useState<MesaPublica>(initialMesa);
  const [sessaoAtiva, setSessaoAtiva] = useState<SessaoMesaPublica | null>(
    initialSessao
  );
  const [aberturaSolicitada, setAberturaSolicitada] = useState<boolean>(
    initialAberturaSolicitada
  );
  const [totalPagoParcialValor, setTotalPagoParcialValor] = useState<number>(
    initialTotalPagoParcialValor
  );
  const [produtos, setProdutos] =
    useState<ProdutoComAdicionais[]>(initialProdutos);
  const [pedidos, setPedidos] = useState<PedidoComItens[]>(initialPedidos);

  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const onSessaoEncerradaRef = useRef(onSessaoEncerrada);
  const onMesaMigradaRef = useRef(onMesaMigrada);
  const sessaoAtivaIdRef = useRef<string | null>(initialSessao?.id ?? null);
  const redirectingMigrationRef = useRef<boolean>(false);
  const mesaStatusRef = useRef<MesaPublica["status"]>(initialMesa.status);
  const produtosNomeMapRef = useRef<Map<string, string>>(
    new Map(initialProdutos.map((p) => [p.id, p.nome]))
  );

  useEffect(() => {
    sessaoAtivaIdRef.current = sessaoAtiva?.id ?? null;
  }, [sessaoAtiva?.id]);

  useEffect(() => {
    mesaStatusRef.current = mesa.status;
  }, [mesa.status]);

  useEffect(() => {
    onSessaoEncerradaRef.current = onSessaoEncerrada;
  }, [onSessaoEncerrada]);

  useEffect(() => {
    onMesaMigradaRef.current = onMesaMigrada;
  }, [onMesaMigrada]);

  useEffect(() => {
    produtosNomeMapRef.current = new Map(produtos.map((p) => [p.id, p.nome]));
  }, [produtos]);

  const syncPedidosSessao = useCallback(
    async (sessaoId: string) => {
      let pedidosRows: Array<{
        id: string;
        numero_sequencial?: number;
        numero_pedido_dia?: number | null;
        restaurante_id: string;
        sessao_mesa_id: string;
        mesa_id: string;
        cliente_nome_opcional: string | null;
        status: PedidoComItens["status"];
        observacao_geral: string | null;
        created_at: string;
      }> | null = null;

      const withDiaRes = await supabase
        .from("pedidos")
        .select(
          "id, numero_sequencial, numero_pedido_dia, restaurante_id, sessao_mesa_id, mesa_id, cliente_nome_opcional, status, observacao_geral, created_at"
        )
        .eq("restaurante_id", restauranteId)
        .eq("sessao_mesa_id", sessaoId)
        .order("created_at", { ascending: false });

      if (withDiaRes.error) {
        const fallbackRes = await supabase
          .from("pedidos")
          .select(
            "id, numero_sequencial, restaurante_id, sessao_mesa_id, mesa_id, cliente_nome_opcional, status, observacao_geral, created_at"
          )
          .eq("restaurante_id", restauranteId)
          .eq("sessao_mesa_id", sessaoId)
          .order("created_at", { ascending: false });
        pedidosRows = fallbackRes.data;
      } else {
        pedidosRows = withDiaRes.data;
      }

      if (!pedidosRows) return;

      const pedidoIds = pedidosRows.map((p) => p.id);
      const itensPorPedido = new Map<string, PedidoItemComProduto[]>();

      if (pedidoIds.length > 0) {
        let itensRows: Array<{
          id: string;
          pedido_id: string;
          produto_id: string;
          nome_produto_snapshot: string;
          quantidade: number;
          preco_unitario: number;
          adicionais_selecionados: Json;
          observacao: string | null;
          origem_ia_upsell: boolean;
          pago?: boolean;
          pago_em?: string | null;
          pagador_nome?: string | null;
          valor_pago?: number | null;
          subtotal: number;
          created_at: string;
        }> | null = null;

        const withPagoRes = await supabase
          .from("pedido_itens")
          .select(
            "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, adicionais_selecionados, observacao, origem_ia_upsell, pago, pago_em, pagador_nome, valor_pago, subtotal, created_at"
          )
          .eq("restaurante_id", restauranteId)
          .in("pedido_id", pedidoIds)
          .order("created_at", { ascending: true });

        if (withPagoRes.error) {
          const withPagoBaseRes = await supabase
            .from("pedido_itens")
            .select(
              "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, adicionais_selecionados, observacao, origem_ia_upsell, pago, pago_em, pagador_nome, subtotal, created_at"
            )
            .eq("restaurante_id", restauranteId)
            .in("pedido_id", pedidoIds)
            .order("created_at", { ascending: true });
          if (withPagoBaseRes.error) {
            const fallbackRes = await supabase
              .from("pedido_itens")
              .select(
                "id, pedido_id, produto_id, nome_produto_snapshot, quantidade, preco_unitario, adicionais_selecionados, observacao, origem_ia_upsell, subtotal, created_at"
              )
              .eq("restaurante_id", restauranteId)
              .in("pedido_id", pedidoIds)
              .order("created_at", { ascending: true });
            itensRows = fallbackRes.data;
          } else {
            itensRows = withPagoBaseRes.data;
          }
        } else {
          itensRows = withPagoRes.data;
        }

        for (const row of itensRows ?? []) {
          const list = itensPorPedido.get(row.pedido_id) ?? [];
          const subtotalNum = Number(row.subtotal);
          const pagoBool = Boolean(row.pago);
          list.push({
            id: row.id,
            pedido_id: row.pedido_id,
            produto_id: row.produto_id,
            produto_nome:
              row.nome_produto_snapshot ||
              produtosNomeMapRef.current.get(row.produto_id) ||
              "Item",
            quantidade: row.quantidade,
            preco_unitario: Number(row.preco_unitario),
            adicionais_selecionados: parseAdicionaisClient(
              row.adicionais_selecionados
            ),
            observacao: row.observacao,
            origem_ia_upsell: row.origem_ia_upsell,
            pago: pagoBool,
            pago_em: row.pago_em ?? null,
            pagador_nome: row.pagador_nome ?? null,
            valor_pago: Number(row.valor_pago ?? (pagoBool ? subtotalNum : 0)),
            subtotal: subtotalNum,
            created_at: row.created_at,
          });
          itensPorPedido.set(row.pedido_id, list);
        }
      }

      setPedidos(
        pedidosRows.map((p) => {
          const itens = itensPorPedido.get(p.id) ?? [];
          return {
            ...p,
            origem_ia_upsell: itens.some((i) => i.origem_ia_upsell),
            itens,
          };
        })
      );
    },
    [restauranteId, supabase]
  );

  const verificarStatusViaApi = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        mesaId: mesa.id,
        restauranteId,
      });
      if (sessaoAtivaIdRef.current) {
        params.set("sessaoId", sessaoAtivaIdRef.current);
      }
      const response = await fetch(`/api/mesa/status?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) return;

      const payload = (await response.json()) as {
        ok?: boolean;
        mesa?: MesaPublica;
        sessaoAtiva?: SessaoMesaPublica | null;
        aberturaSolicitada?: boolean;
        totalPagoParcialValor?: number;
        migracaoMesa?: MigracaoMesaInfo | null;
      };

      if (!payload.ok || !payload.mesa) return;

      if (payload.migracaoMesa) {
        if (!redirectingMigrationRef.current) {
          redirectingMigrationRef.current = true;
          onMesaMigradaRef.current?.(payload.migracaoMesa);
          router.replace(
            `/${payload.migracaoMesa.slug}/mesa/${payload.migracaoMesa.novaMesaQrToken}`
          );
        }
        return;
      }

      const apiMesa = payload.mesa;
      if (typeof payload.totalPagoParcialValor === "number") {
        setTotalPagoParcialValor(payload.totalPagoParcialValor);
      }

      if (
        (apiMesa.status === "ocupada" ||
          apiMesa.status === "fechamento_solicitado") &&
        apiMesa.sessao_atual_id &&
        payload.sessaoAtiva
      ) {
        const estavaBloqueada = !sessaoAtivaIdRef.current;
        const sessaoMudou = sessaoAtivaIdRef.current !== payload.sessaoAtiva.id;
        const statusMudou = mesaStatusRef.current !== apiMesa.status;

        if (estavaBloqueada || sessaoMudou || statusMudou) {
          setMesa(apiMesa);
          setSessaoAtiva({
            ...payload.sessaoAtiva,
            valor_total: Number(payload.sessaoAtiva.valor_total),
          });
          setAberturaSolicitada(false);
        }

        if (estavaBloqueada || sessaoMudou || statusMudou) {
          await syncPedidosSessao(payload.sessaoAtiva.id);
          if (estavaBloqueada || sessaoMudou) {
            router.refresh();
          }
        }
        return;
      }

      if (
        apiMesa.status === "livre" ||
        apiMesa.sessao_atual_id === null ||
        !payload.sessaoAtiva
      ) {
        const estavaAtiva =
          Boolean(sessaoAtivaIdRef.current) ||
          mesaStatusRef.current === "ocupada" ||
          mesaStatusRef.current === "fechamento_solicitado";

        if (estavaAtiva || mesaStatusRef.current !== apiMesa.status) {
          setMesa({
            ...apiMesa,
            status: apiMesa.status === "aguardando_abertura" ? "aguardando_abertura" : "livre",
            sessao_atual_id: null,
          });
        }
        setSessaoAtiva(null);
        setPedidos([]);
        setTotalPagoParcialValor(0);
        setAberturaSolicitada(Boolean(payload.aberturaSolicitada));

        if (estavaAtiva) {
          onSessaoEncerradaRef.current?.();
          router.refresh();
        }
        return;
      }

      setMesa(apiMesa);
      setAberturaSolicitada(Boolean(payload.aberturaSolicitada));
    } catch {
      // Ignore transient network errors during background polling.
    }
  }, [mesa.id, restauranteId, router, syncPedidosSessao]);

  const syncSessaoById = useCallback(
    async (sessaoId: string | null) => {
      if (!sessaoId) {
        setSessaoAtiva(null);
        setPedidos([]);
        return;
      }

      const { data: sessao } = await supabase
        .from("sessoes_mesa")
        .select(
          "id, restaurante_id, mesa_id, status, aberta_em, modo_fechamento, qtd_pessoas_divisao, valor_total"
        )
        .eq("id", sessaoId)
        .eq("restaurante_id", restauranteId)
        .eq("status", "ativa")
        .maybeSingle();

      if (sessao) {
        setSessaoAtiva({
          ...sessao,
          valor_total: Number(sessao.valor_total),
        });
        setAberturaSolicitada(false);
        await syncPedidosSessao(sessao.id);
        router.refresh();
      } else {
        // Fallback via servidor caso RLS anônimo restrinja leitura direta de sessoes_mesa.
        await verificarStatusViaApi();
      }
    },
    [restauranteId, router, supabase, syncPedidosSessao, verificarStatusViaApi]
  );

  useEffect(() => {
    const channel = supabase
      .channel(`mesa-live-${mesa.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "mesas",
          filter: `id=eq.${mesa.id}`,
        },
        (payload) => {
          const updated = payload.new as MesaPublica;
          setMesa(updated);
          if (updated.status === "aguardando_abertura") {
            setAberturaSolicitada(true);
          }
          if (updated.status === "livre" || updated.sessao_atual_id === null) {
            if (sessaoAtivaIdRef.current) {
              // Verifica antes se a sessão migrou para outra mesa (troca autorizada)
              void verificarStatusViaApi();
              return;
            }
            setMesa({ ...updated, status: "livre", sessao_atual_id: null });
            setAberturaSolicitada(false);
            setSessaoAtiva(null);
            setPedidos([]);
            onSessaoEncerradaRef.current?.();
            router.refresh();
            return;
          }
          if (updated.status === "ocupada" || updated.sessao_atual_id) {
            setAberturaSolicitada(false);
            void syncSessaoById(updated.sessao_atual_id);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "sessoes_mesa",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        (payload) => {
          const row = payload.new as SessaoMesaPublica | undefined;
          if (!row) return;
          if (
            row.id === sessaoAtivaIdRef.current &&
            row.mesa_id !== mesa.id &&
            row.status === "ativa"
          ) {
            void verificarStatusViaApi();
            return;
          }
          if (row.mesa_id !== mesa.id) return;
          if (row.status === "ativa") {
            setMesa((prev) => ({
              ...prev,
              status:
                prev.status === "fechamento_solicitado"
                  ? "fechamento_solicitado"
                  : "ocupada",
              sessao_atual_id: row.id,
            }));
            setAberturaSolicitada(false);
            setSessaoAtiva({
              ...row,
              valor_total: Number(row.valor_total),
            });
            void syncPedidosSessao(row.id);
            router.refresh();
          } else if (row.status === "encerrada") {
            setMesa((prev) => ({
              ...prev,
              status: "livre",
              sessao_atual_id: null,
            }));
            setSessaoAtiva(null);
            setPedidos([]);
            setAberturaSolicitada(false);
            onSessaoEncerradaRef.current?.();
            router.refresh();
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chamados_garcom",
          filter: `mesa_id=eq.${mesa.id}`,
        },
        (payload) => {
          const row = payload.new as { tipo?: string; status?: string };
          if (row?.tipo === "abertura_mesa" && row.status === "pendente") {
            setAberturaSolicitada(true);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "produtos",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        (payload) => {
          const updated = payload.new as {
            id: string;
            disponivel: boolean;
            preco: number;
          };
          setProdutos((prev) =>
            prev.map((prod) =>
              prod.id === updated.id
                ? {
                    ...prod,
                    disponivel: updated.disponivel,
                    preco: Number(updated.preco),
                  }
                : prod
            )
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    mesa.id,
    restauranteId,
    router,
    supabase,
    syncPedidosSessao,
    syncSessaoById,
    verificarStatusViaApi,
  ]);

  useEffect(() => {
    const waitingForUnlock =
      !sessaoAtiva ||
      mesa.status === "livre" ||
      mesa.status === "aguardando_abertura";
    const pollIntervalMs = waitingForUnlock ? 2500 : 3000;

    const intervalId = window.setInterval(() => {
      if (document.hidden) return;
      void verificarStatusViaApi();
    }, pollIntervalMs);

    const handleVisibilityChange = () => {
      if (!document.hidden && document.visibilityState === "visible") {
        void verificarStatusViaApi();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [mesa.status, sessaoAtiva, verificarStatusViaApi]);

  useEffect(() => {
    if (!sessaoAtiva?.id) return;

    const sessaoChannel = supabase
      .channel(`sessao-pedidos-${sessaoAtiva.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pedidos",
          filter: `sessao_mesa_id=eq.${sessaoAtiva.id}`,
        },
        () => {
          void syncPedidosSessao(sessaoAtiva.id);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pedido_itens",
          filter: `restaurante_id=eq.${restauranteId}`,
        },
        () => {
          void syncPedidosSessao(sessaoAtiva.id);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(sessaoChannel);
    };
  }, [restauranteId, sessaoAtiva?.id, supabase, syncPedidosSessao]);

  const broadcastFechamentoCaixa = useCallback(
    async (payload: FechamentoBroadcastPayload) => {
      const caixaChannel = supabase.channel(`caixa:${restauranteId}`);
      await new Promise<void>((resolve) => {
        caixaChannel.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            void caixaChannel
              .send({
                type: "broadcast",
                event: "fechamento_solicitado",
                payload,
              })
              .finally(() => {
                void supabase.removeChannel(caixaChannel);
                resolve();
              });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            void supabase.removeChannel(caixaChannel);
            resolve();
          }
        });
      });
    },
    [restauranteId, supabase]
  );

  return {
    mesa,
    sessaoAtiva,
    aberturaSolicitada,
    setAberturaSolicitada,
    totalPagoParcialValor,
    produtos,
    pedidos,
    syncPedidosSessao,
    broadcastFechamentoCaixa,
    verificarStatusViaApi,
  };
}
