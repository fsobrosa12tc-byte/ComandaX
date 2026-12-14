"use client";

import {
  BellRing,
  CheckCircle2,
  Receipt,
  Send,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { chamarGarcomAction } from "../actions";
import { formatCurrencyBRL, formatMesaLabel, getSaldoAbertoItem } from "../format";
import { useMesaRealtime } from "../hooks/use-mesa-realtime";
import type {
  ItemCarrinhoLocal,
  MesaBootstrapData,
  ModoFechamentoConta,
  ProdutoComAdicionais,
} from "../types";
import { CardapioTab } from "./CardapioTab";
import { FechamentoDrawer } from "./FechamentoDrawer";
import { MinhaComandaTab } from "./MinhaComandaTab";
import { ProdutoDrawer } from "./ProdutoDrawer";
import { TravaAntiTrote } from "./TravaAntiTrote";
import { TrocaMesaDrawer } from "./TrocaMesaDrawer";
import { UpsellChefCard } from "./UpsellChefCard";

const STORAGE_NAME_KEY = "comandax_cliente_primeiro_nome";

type ActiveTab = "cardapio" | "comanda";

interface MesaClienteShellProps {
  initialData: MesaBootstrapData;
}

export function MesaClienteShell({ initialData }: MesaClienteShellProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("cardapio");
  const [selectedProduto, setSelectedProduto] =
    useState<ProdutoComAdicionais | null>(null);
  const [carrinho, setCarrinho] = useState<ItemCarrinhoLocal[]>([]);
  const [clienteNome, setClienteNome] = useState("");
  const [fechamentoOpen, setFechamentoOpen] = useState(false);
  const [trocaMesaOpen, setTrocaMesaOpen] = useState(false);
  const [fechamentoSolicitado, setFechamentoSolicitado] = useState(
    initialData.mesa.status === "fechamento_solicitado"
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const cartStorageKey = `comandax_mesa_cart_${initialData.mesa.id}`;

  const handleSessaoEncerrada = useCallback(() => {
    setCarrinho([]);
    setSelectedProduto(null);
    setFechamentoOpen(false);
    setFechamentoSolicitado(false);
    setActiveTab("cardapio");
    setClienteNome("");
    try {
      window.localStorage.removeItem(cartStorageKey);
      window.localStorage.removeItem(STORAGE_NAME_KEY);
    } catch {
      // Ignore storage errors in private mode.
    }
  }, [cartStorageKey]);

  const handleMesaMigrada = useCallback(
    (info: {
      novaMesaId: string;
      novaMesaNumero: string;
      novaMesaQrToken: string;
      slug: string;
    }) => {
      try {
        const oldCart = window.localStorage.getItem(cartStorageKey);
        if (oldCart) {
          window.localStorage.setItem(
            `comandax_mesa_cart_${info.novaMesaId}`,
            oldCart
          );
          window.localStorage.removeItem(cartStorageKey);
        }
      } catch {
        // Ignore storage errors in private mode.
      }
      setTrocaMesaOpen(false);
      setFechamentoOpen(false);
      setToastMessage(
        `Troca autorizada para ${formatMesaLabel(
          info.novaMesaNumero
        )}! Redirecionando...`
      );
    },
    [cartStorageKey]
  );

  const {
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
  } = useMesaRealtime({
    restauranteId: initialData.restaurante.id,
    initialMesa: initialData.mesa,
    initialSessao: initialData.sessaoAtiva,
    initialAberturaSolicitada: initialData.aberturaSolicitada,
    initialTotalPagoParcialValor: initialData.totalPagoParcialValor ?? 0,
    initialProdutos: initialData.produtos,
    initialPedidos: initialData.pedidos,
    onSessaoEncerrada: handleSessaoEncerrada,
    onMesaMigrada: handleMesaMigrada,
  });

  useEffect(() => {
    setFechamentoSolicitado(mesa.status === "fechamento_solicitado");
  }, [mesa.status]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_NAME_KEY);
      if (saved) setClienteNome(saved);
      const savedCart = window.localStorage.getItem(cartStorageKey);
      if (savedCart && initialData.sessaoAtiva) {
        const parsed = JSON.parse(savedCart) as ItemCarrinhoLocal[];
        if (Array.isArray(parsed)) setCarrinho(parsed);
      } else if (!initialData.sessaoAtiva) {
        window.localStorage.removeItem(cartStorageKey);
      }
    } catch {
      // Ignore storage access errors in private mode.
    }
  }, [cartStorageKey, initialData.sessaoAtiva]);

  useEffect(() => {
    try {
      if (carrinho.length > 0) {
        window.localStorage.setItem(cartStorageKey, JSON.stringify(carrinho));
      } else {
        window.localStorage.removeItem(cartStorageKey);
      }
    } catch {
      // Ignore storage errors.
    }
  }, [carrinho, cartStorageKey]);

  const handleClienteNomeChange = (nome: string) => {
    setClienteNome(nome);
    try {
      window.localStorage.setItem(STORAGE_NAME_KEY, nome);
    } catch {
      // Ignore storage errors.
    }
  };

  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((current) => (current === message ? null : current));
    }, 3500);
  };

  const subtotalComanda = useMemo(() => {
    const somaNaoPagos = pedidos
      .filter((p) => p.status !== "cancelado")
      .reduce(
        (acc, pedido) =>
          acc +
          pedido.itens.reduce(
            (sum, item) => sum + getSaldoAbertoItem(item),
            0
          ),
        0
      );
    return Math.max(
      0,
      Number((somaNaoPagos - totalPagoParcialValor).toFixed(2))
    );
  }, [pedidos, totalPagoParcialValor]);

  const totalCarrinho = useMemo(
    () =>
      carrinho.reduce(
        (acc, item) => acc + item.precoUnitarioComAdicionais * item.quantidade,
        0
      ),
    [carrinho]
  );

  const qtdItensCarrinho = useMemo(
    () => carrinho.reduce((acc, item) => acc + item.quantidade, 0),
    [carrinho]
  );

  const isBloqueada =
    !sessaoAtiva ||
    mesa.status === "livre" ||
    mesa.status === "aguardando_abertura";

  const handleSolicitarAbertura = () => {
    setErrorMessage(null);
    startTransition(async () => {
      try {
        const response = await fetch("/api/mesa/solicitar-abertura", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            mesaId: mesa.id,
            qrToken: mesa.qr_code_token,
            restauranteId: initialData.restaurante.id,
            slug: initialData.restaurante.slug,
          }),
        });

        const payload = (await response.json()) as {
          ok?: boolean;
          error?: string;
          data?: {
            mesaStatus?: string;
            sessaoAtualId?: string | null;
          };
        };

        if (!response.ok || !payload.ok) {
          setErrorMessage(
            payload.error ?? "Não foi possível solicitar abertura agora."
          );
          return;
        }

        if (
          payload.data?.mesaStatus === "ocupada" &&
          payload.data?.sessaoAtualId
        ) {
          await verificarStatusViaApi();
          return;
        }

        setAberturaSolicitada(true);
      } catch {
        setErrorMessage(
          "Falha de conexão ao avisar o garçom. Verifique sua internet."
        );
      }
    });
  };

  const handleAdicionarAoCarrinho = (item: ItemCarrinhoLocal) => {
    setCarrinho((prev) => [...prev, item]);
    setSelectedProduto(null);
    showToast(`${item.quantidade}x ${item.produtoNome} pronto para enviar!`);
  };

  const handleAdicionarUpsellOneClick = (produto: ProdutoComAdicionais) => {
    setCarrinho((prev) => [
      ...prev,
      {
        localId: `${produto.id}-ia-${Date.now()}`,
        produtoId: produto.id,
        produtoNome: produto.nome,
        precoBase: produto.preco,
        quantidade: 1,
        adicionais: [],
        observacaoItem: "",
        precoUnitarioComAdicionais: produto.preco,
        origemIaUpsell: true,
      },
    ]);
    showToast(`Chef IA: ${produto.nome} adicionado com 1 clique!`);
  };

  const handleEnviarPedido = () => {
    if (!sessaoAtiva || carrinho.length === 0) return;
    setErrorMessage(null);

    const possuiConversaoIa = carrinho.some((item) => item.origemIaUpsell);

    startTransition(async () => {
      try {
        const response = await fetch("/api/pedidos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            restauranteId: initialData.restaurante.id,
            slug: initialData.restaurante.slug,
            mesaId: mesa.id,
            qrToken: mesa.qr_code_token,
            sessaoMesaId: sessaoAtiva.id,
            clienteNomeOpcional: clienteNome || null,
            origemIaUpsell: possuiConversaoIa,
            itens: carrinho.map((item) => ({
              produtoId: item.produtoId,
              quantidade: item.quantidade,
              adicionalItemIds: item.adicionais.map((a) => a.item_id),
              observacaoItem: item.observacaoItem || undefined,
              origemIaUpsell: Boolean(item.origemIaUpsell),
            })),
          }),
        });

        const payload = (await response.json()) as {
          ok?: boolean;
          error?: string;
          data?: { pedidoId: string; sessaoMesaId: string };
        };

        if (!response.ok || !payload.ok || !payload.data) {
          setErrorMessage(
            payload.error ?? "Não foi possível enviar o pedido."
          );
          if (response.status === 409) {
            await verificarStatusViaApi();
          }
          return;
        }

        setCarrinho([]);
        await syncPedidosSessao(payload.data.sessaoMesaId);
        setActiveTab("comanda");
        showToast("Pedido enviado para a cozinha!");
      } catch {
        setErrorMessage(
          "Falha de conexão ao enviar seu pedido. Tente novamente."
        );
      }
    });
  };

  const handleChamarGarcom = () => {
    if (!sessaoAtiva) return;
    setErrorMessage(null);

    startTransition(async () => {
      const result = await chamarGarcomAction({
        restauranteId: initialData.restaurante.id,
        mesaId: mesa.id,
        sessaoMesaId: sessaoAtiva.id,
      });

      if (!result.ok) {
        setErrorMessage(result.error ?? "Não foi possível chamar o garçom.");
        return;
      }

      showToast("Garçom chamado! Já estamos indo até a sua mesa.");
    });
  };

  const handleConfirmarFechamento = (payload: {
    modoFechamento: ModoFechamentoConta;
    qtdPessoasDivisao?: number;
    pagadorNome?: string;
    valorItensSelecionados?: number;
    valorIndividualCalculado?: number;
    itensSelecionados?: Array<{
      pedidoItemId: string;
      produtoNome: string;
      fracaoDivisao: number;
      valorParcela: number;
    }>;
  }) => {
    if (!sessaoAtiva) return;
    setErrorMessage(null);

    startTransition(async () => {
      try {
        const itensIds =
          payload.itensSelecionados?.map((item) => item.pedidoItemId) ?? [];

        const response = await fetch("/api/mesa/solicitar-fechamento", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            restauranteId: initialData.restaurante.id,
            slug: initialData.restaurante.slug,
            mesaId: mesa.id,
            qrToken: mesa.qr_code_token,
            modoFechamento: payload.modoFechamento,
            qtdPessoasDivisao: payload.qtdPessoasDivisao,
            pagadorNome: payload.pagadorNome ?? null,
            itensIds,
            valorItensSelecionados: payload.valorItensSelecionados,
            valorSolicitado:
              payload.valorIndividualCalculado ?? subtotalComanda,
          }),
        });

        const resBody = (await response.json()) as {
          ok?: boolean;
          error?: string;
        };

        if (!response.ok || !resBody.ok) {
          setErrorMessage(
            resBody.error ?? "Erro ao solicitar fechamento no caixa."
          );
          return;
        }

        await broadcastFechamentoCaixa({
          restauranteId: initialData.restaurante.id,
          mesaId: mesa.id,
          mesaNumero: mesa.numero_identificador,
          sessaoMesaId: sessaoAtiva.id,
          modoFechamento: payload.modoFechamento,
          qtdPessoasDivisao: payload.qtdPessoasDivisao,
          pagadorNome: payload.pagadorNome ?? null,
          valorTotalMesa: subtotalComanda,
          valorItensSelecionados: payload.valorItensSelecionados,
          valorIndividualCalculado: payload.valorIndividualCalculado,
          itensSelecionados: payload.itensSelecionados,
          solicitadoEm: new Date().toISOString(),
        });

        setFechamentoSolicitado(true);
        setFechamentoOpen(false);
        showToast(
          payload.modoFechamento === "por_itens"
            ? "Caixa notificado com os itens selecionados! Você pode continuar na mesa."
            : "Caixa notificado com a sua forma de divisão!"
        );
        await verificarStatusViaApi();
      } catch {
        setErrorMessage("Falha de conexão ao notificar o caixa.");
      }
    });
  };

  if (isBloqueada) {
    return (
      <TravaAntiTrote
        restaurante={initialData.restaurante}
        mesa={mesa}
        aberturaSolicitada={aberturaSolicitada}
        isSubmitting={isPending}
        errorMessage={errorMessage}
        onSolicitarAbertura={handleSolicitarAbertura}
      />
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-[#090E1A] pb-36 text-slate-50">
      {toastMessage ? (
        <div
          role="status"
          className="fixed left-1/2 top-4 z-50 flex w-[calc(100%-2rem)] max-w-[396px] -translate-x-1/2 items-center gap-2 rounded-xl border border-emerald-500/40 bg-[#111827] px-4 py-3 text-xs font-medium text-emerald-300 shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="mx-4 mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
        >
          {errorMessage}
        </div>
      ) : null}

      {activeTab === "cardapio" ? (
        <CardapioTab
          categorias={initialData.categorias}
          produtos={produtos}
          mesaNumero={mesa.numero_identificador}
          restauranteNome={initialData.restaurante.nome}
          onSelectProduto={setSelectedProduto}
          onAbrirTrocaMesa={() => setTrocaMesaOpen(true)}
        />
      ) : (
        <MinhaComandaTab
          mesaNumero={mesa.numero_identificador}
          pedidos={pedidos}
          subtotalAcumulado={subtotalComanda}
          totalPagoPorValor={totalPagoParcialValor}
          fechamentoSolicitado={fechamentoSolicitado}
          onAbrirFechamento={() => setFechamentoOpen(true)}
          onAbrirTrocaMesa={() => setTrocaMesaOpen(true)}
        />
      )}

      {/* Botão flutuante Chamar Garçom */}
      <button
        type="button"
        disabled={isPending}
        onClick={handleChamarGarcom}
        aria-label="Chamar Garçom"
        className={`fixed right-4 z-30 flex h-12 items-center gap-2 rounded-full border border-amber-500/40 bg-[#111827]/95 px-4 text-xs font-semibold text-amber-300 shadow-lg shadow-slate-950/60 backdrop-blur-md transition-transform active:scale-95 ${
          qtdItensCarrinho > 0 ? "bottom-36" : "bottom-20"
        }`}
      >
        <BellRing className="h-4 w-4 text-amber-400" />
        <span>Chamar Garçom</span>
      </button>

      {/* Barra fixa inferior (Thumb Zone): Sugestão IA + Envio rápido + Navegação */}
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[428px] border-t border-slate-800 bg-[#090E1A]/95 backdrop-blur-md">
        {qtdItensCarrinho > 0 ? (
          <>
            <UpsellChefCard
              restauranteId={initialData.restaurante.id}
              iaUpsellAtiva={initialData.restaurante.ia_upsell_ativa}
              carrinho={carrinho}
              produtos={produtos}
              categorias={initialData.categorias}
              onAddOneClick={handleAdicionarUpsellOneClick}
            />
            <div className="max-h-36 space-y-1.5 overflow-y-auto border-b border-slate-800/80 px-4 py-2">
              {carrinho.map((item) => (
                <div
                  key={item.localId}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#111827] px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-white">
                      <span className="text-emerald-400">
                        {item.quantidade}x
                      </span>{" "}
                      {item.produtoNome}
                    </p>
                    {item.adicionais.length > 0 ? (
                      <p className="truncate text-[11px] text-slate-400">
                        + {item.adicionais.map((a) => a.nome).join(", ")}
                      </p>
                    ) : null}
                    {item.observacaoItem ? (
                      <p className="mt-1 inline-block rounded-md border border-amber-800/50 bg-amber-950/40 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                        Obs: {item.observacaoItem}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-semibold text-slate-200">
                      {formatCurrencyBRL(
                        item.precoUnitarioComAdicionais * item.quantidade
                      )}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remover ${item.produtoNome} do carrinho`}
                      onClick={() =>
                        setCarrinho((prev) =>
                          prev.filter((c) => c.localId !== item.localId)
                        )
                      }
                      className="rounded-md p-1 text-slate-400 hover:bg-rose-950/40 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-b border-slate-800/80 px-4 py-2.5">
              <button
                type="button"
                disabled={isPending}
                onClick={handleEnviarPedido}
                className="flex min-h-12 w-full items-center justify-between rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition-colors active:bg-emerald-400 disabled:opacity-60"
              >
                <span className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4" />
                  <span>
                    {isPending
                      ? "Enviando pedido..."
                      : `Enviar Pedido (${qtdItensCarrinho})`}
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span>{formatCurrencyBRL(totalCarrinho)}</span>
                  <Send className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>
          </>
        ) : null}

        <nav
          aria-label="Navegação da mesa"
          className="grid grid-cols-2 px-2 py-2"
        >
          <button
            type="button"
            onClick={() => setActiveTab("cardapio")}
            className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium transition-colors ${
              activeTab === "cardapio"
                ? "text-emerald-400"
                : "text-slate-400"
            }`}
          >
            <UtensilsCrossed className="h-5 w-5" />
            <span>Cardápio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("comanda")}
            className={`relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium transition-colors ${
              activeTab === "comanda" ? "text-cyan-400" : "text-slate-400"
            }`}
          >
            <Receipt className="h-5 w-5" />
            <span>
              Minha Comanda
              {pedidos.length > 0 ? ` (${pedidos.length})` : ""}
            </span>
          </button>
        </nav>
      </div>

      {selectedProduto ? (
        <ProdutoDrawer
          produto={selectedProduto}
          clienteNome={clienteNome}
          onChangeClienteNome={handleClienteNomeChange}
          onClose={() => setSelectedProduto(null)}
          onConfirm={handleAdicionarAoCarrinho}
        />
      ) : null}

      {fechamentoOpen ? (
        <FechamentoDrawer
          mesaNumero={mesa.numero_identificador}
          pedidos={pedidos}
          totalMesa={subtotalComanda}
          isSubmitting={isPending}
          onClose={() => setFechamentoOpen(false)}
          onConfirm={handleConfirmarFechamento}
        />
      ) : null}

      {trocaMesaOpen ? (
        <TrocaMesaDrawer
          restauranteId={initialData.restaurante.id}
          slug={initialData.restaurante.slug}
          mesaAtualId={mesa.id}
          mesaAtualNumero={mesa.numero_identificador}
          qrToken={mesa.qr_code_token}
          onClose={() => setTrocaMesaOpen(false)}
          onSuccess={(destinoNumero) => {
            setTrocaMesaOpen(false);
            showToast(
              `Solicitação de troca para a ${formatMesaLabel(
                destinoNumero
              )} enviada. Aguardando autorização do garçom...`
            );
          }}
        />
      ) : null}
    </div>
  );
}
