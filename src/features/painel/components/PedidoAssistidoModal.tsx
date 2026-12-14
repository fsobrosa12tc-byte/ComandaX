"use client";

import {
  Check,
  Minus,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { formatCurrencyBRL, formatMesaLabel } from "@/features/mesa/format";
import type {
  AdicionalSelecionado,
  CategoriaPublica,
  ItemCarrinhoLocal,
  ProdutoComAdicionais,
} from "@/features/mesa/types";
import type { MesaOperacional } from "../types";

const GARCOM_QUICK_OBS_CHIPS = [
  "Sem cebola",
  "Sem tomate",
  "Sem molho",
  "Sem gelo",
  "Sem picles",
  "Bem passado",
];

interface PedidoAssistidoModalProps {
  mesa: MesaOperacional;
  categorias: CategoriaPublica[];
  produtos: ProdutoComAdicionais[];
  onClose: () => void;
  onSuccess: () => void;
}

export function PedidoAssistidoModal({
  mesa,
  categorias,
  produtos,
  onClose,
  onSuccess,
}: PedidoAssistidoModalProps) {
  const [clienteNome, setClienteNome] = useState("");
  const [busca, setBusca] = useState("");
  const [categoriaAtivaId, setCategoriaAtivaId] = useState<string>("todas");
  const [produtoSelecionado, setProdutoSelecionado] =
    useState<ProdutoComAdicionais | null>(null);
  const [quantidadeItem, setQuantidadeItem] = useState(1);
  const [observacaoItem, setObservacaoItem] = useState("");
  const [selecoesPorGrupo, setSelecoesPorGrupo] = useState<
    Record<string, string[]>
  >({});
  const [carrinho, setCarrinho] = useState<ItemCarrinhoLocal[]>([]);
  const [observacaoGeral, setObservacaoGeral] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const produtosFiltrados = useMemo(() => {
    const query = busca.trim().toLowerCase();
    return produtos.filter((p) => {
      if (!p.disponivel) return false;
      const matchesCategoria =
        categoriaAtivaId === "todas" || p.categoria_id === categoriaAtivaId;
      if (!matchesCategoria) return false;
      if (!query) return true;
      return (
        p.nome.toLowerCase().includes(query) ||
        (p.descricao?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [busca, categoriaAtivaId, produtos]);

  const abrirPersonalizacao = (produto: ProdutoComAdicionais) => {
    setProdutoSelecionado(produto);
    setQuantidadeItem(1);
    setObservacaoItem("");
    setSelecoesPorGrupo({});
    setErrorMessage(null);
  };

  const toggleAdicional = (
    grupoId: string,
    itemId: string,
    maxEscolhas: number
  ) => {
    setSelecoesPorGrupo((prev) => {
      const atual = prev[grupoId] ?? [];
      if (atual.includes(itemId)) {
        return { ...prev, [grupoId]: atual.filter((id) => id !== itemId) };
      }
      if (maxEscolhas === 1) {
        return { ...prev, [grupoId]: [itemId] };
      }
      if (atual.length >= maxEscolhas) {
        return prev;
      }
      return { ...prev, [grupoId]: [...atual, itemId] };
    });
  };

  const adicionaisSelecionados = useMemo<AdicionalSelecionado[]>(() => {
    if (!produtoSelecionado) return [];
    const lista: AdicionalSelecionado[] = [];
    for (const grupo of produtoSelecionado.grupos_adicionais) {
      const ids = selecoesPorGrupo[grupo.id] ?? [];
      for (const item of grupo.itens) {
        if (ids.includes(item.id)) {
          lista.push({
            grupo_id: grupo.id,
            grupo_nome: grupo.nome,
            item_id: item.id,
            nome: item.nome,
            preco_adicional: item.preco_adicional,
          });
        }
      }
    }
    return lista;
  }, [produtoSelecionado, selecoesPorGrupo]);

  const gruposPendentes = useMemo(() => {
    if (!produtoSelecionado) return [];
    return produtoSelecionado.grupos_adicionais.filter((grupo) => {
      const count = (selecoesPorGrupo[grupo.id] ?? []).length;
      return count < grupo.min_escolhas;
    });
  }, [produtoSelecionado, selecoesPorGrupo]);

  const precoUnitarioAtual = useMemo(() => {
    if (!produtoSelecionado) return 0;
    const extras = adicionaisSelecionados.reduce(
      (acc, add) => acc + add.preco_adicional,
      0
    );
    return produtoSelecionado.preco + extras;
  }, [adicionaisSelecionados, produtoSelecionado]);

  const totalCarrinho = useMemo(
    () =>
      carrinho.reduce(
        (acc, item) => acc + item.precoUnitarioComAdicionais * item.quantidade,
        0
      ),
    [carrinho]
  );

  const handleAdicionarItemAoCarrinho = () => {
    if (!produtoSelecionado || gruposPendentes.length > 0) return;
    setCarrinho((prev) => [
      ...prev,
      {
        localId: `${produtoSelecionado.id}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        produtoId: produtoSelecionado.id,
        produtoNome: produtoSelecionado.nome,
        precoBase: produtoSelecionado.preco,
        quantidade: quantidadeItem,
        adicionais: adicionaisSelecionados,
        observacaoItem: observacaoItem.trim(),
        precoUnitarioComAdicionais: precoUnitarioAtual,
      },
    ]);
    setProdutoSelecionado(null);
    setQuantidadeItem(1);
    setObservacaoItem("");
    setSelecoesPorGrupo({});
  };

  const handleEnviarPedido = () => {
    if (carrinho.length === 0) {
      setErrorMessage("Adicione ao menos 1 item antes de enviar à cozinha.");
      return;
    }

    setErrorMessage(null);
    startTransition(async () => {
      try {
        const response = await fetch("/api/pedidos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            restauranteId: mesa.restaurante_id,
            mesaId: mesa.id,
            qrToken: mesa.qr_code_token,
            sessaoMesaId: mesa.sessao_atual_id,
            clienteNomeOpcional: clienteNome.trim() || null,
            observacoes: observacaoGeral.trim() || null,
            modoGarcom: true,
            itens: carrinho.map((item) => ({
              produtoId: item.produtoId,
              quantidade: item.quantidade,
              adicionalItemIds: item.adicionais.map((a) => a.item_id),
              observacaoItem: item.observacaoItem || undefined,
            })),
          }),
        });

        const payload = (await response.json()) as {
          ok?: boolean;
          error?: string;
        };

        if (!response.ok || !payload.ok) {
          setErrorMessage(
            payload.error ?? "Erro ao registrar pedido assistido."
          );
          return;
        }

        onSuccess();
      } catch {
        setErrorMessage("Falha de comunicação ao enviar pedido para a cozinha.");
      }
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/85 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Pedido assistido ${formatMesaLabel(mesa.numero_identificador)}`}
    >
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-[#090E1A] shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#090E1A] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white sm:text-lg">
                Lançar Pedido • {formatMesaLabel(mesa.numero_identificador)}
              </h3>
              <p className="text-xs text-slate-400">
                Atendimento assistido pelo garçom • Disparo direto na cozinha/bar
              </p>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-end gap-2.5 sm:max-w-xs">
            <input
              type="text"
              maxLength={60}
              value={clienteNome}
              onChange={(e) => setClienteNome(e.target.value)}
              placeholder="Nome do cliente (opcional)"
              aria-label="Nome do cliente (opcional)"
              className="h-10 w-full rounded-xl border border-slate-800 bg-[#111827] px-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar pedido assistido"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {errorMessage ? (
          <div className="mx-5 mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
            {errorMessage}
          </div>
        ) : null}

        {/* Conteúdo: Cardápio / Personalização + Carrinho */}
        <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Coluna Esquerda: Cardápio ou Personalização do Item */}
          <div className="flex flex-1 flex-col overflow-y-auto border-b border-slate-800 p-4 lg:border-b-0 lg:border-r">
            {produtoSelecionado ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <button
                      type="button"
                      onClick={() => setProdutoSelecionado(null)}
                      className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                    >
                      ← Voltar ao cardápio
                    </button>
                    <h4 className="mt-1 text-base font-bold text-white">
                      {produtoSelecionado.nome}
                    </h4>
                    <p className="text-xs font-semibold text-emerald-400">
                      Base: {formatCurrencyBRL(produtoSelecionado.preco)}
                    </p>
                  </div>
                </div>

                {/* Grupos de Adicionais */}
                {produtoSelecionado.grupos_adicionais.map((grupo) => {
                  const selecionados = selecoesPorGrupo[grupo.id] ?? [];
                  const obrigatorio = grupo.min_escolhas > 0;
                  const satisfeito = selecionados.length >= grupo.min_escolhas;

                  return (
                    <div
                      key={grupo.id}
                      className="rounded-xl border border-slate-800 bg-[#111827] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {grupo.nome}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {grupo.max_escolhas === 1
                              ? "Escolha 1 opção"
                              : `Até ${grupo.max_escolhas} opções`}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            obrigatorio
                              ? satisfeito
                                ? "bg-emerald-500/15 text-emerald-400"
                                : "bg-amber-500/15 text-amber-400"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {obrigatorio ? "Obrigatório" : "Opcional"}
                        </span>
                      </div>

                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        {grupo.itens
                          .filter((i) => i.disponivel)
                          .map((item) => {
                            const selected = selecionados.includes(item.id);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() =>
                                  toggleAdicional(
                                    grupo.id,
                                    item.id,
                                    grupo.max_escolhas
                                  )
                                }
                                className={`flex min-h-10 items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                                  selected
                                    ? "border-emerald-500 bg-emerald-500/15 text-white"
                                    : "border-slate-800 bg-[#090E1A] text-slate-300"
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <span
                                    className={`flex h-4 w-4 items-center justify-center rounded border ${
                                      selected
                                        ? "border-emerald-500 bg-emerald-500 text-slate-950"
                                        : "border-slate-600"
                                    }`}
                                  >
                                    {selected ? (
                                      <Check className="h-3 w-3" />
                                    ) : null}
                                  </span>
                                  <span>{item.nome}</span>
                                </span>
                                {item.preco_adicional > 0 ? (
                                  <span className="font-semibold text-emerald-400">
                                    +{formatCurrencyBRL(item.preco_adicional)}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  );
                })}

                {/* Observação do Item */}
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
                  <label
                    htmlFor="garcom-obs-item"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    Observação do Item (cozinha / bar)
                  </label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {GARCOM_QUICK_OBS_CHIPS.map((chip) => {
                      const active = observacaoItem
                        .toLowerCase()
                        .includes(chip.toLowerCase());
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            setObservacaoItem((prev) => {
                              const trimmed = prev.trim();
                              if (
                                trimmed
                                  .toLowerCase()
                                  .includes(chip.toLowerCase())
                              ) {
                                return prev;
                              }
                              return trimmed ? `${trimmed}, ${chip}` : chip;
                            })
                          }
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? "border-amber-600/70 bg-amber-950/60 text-amber-300"
                              : "border-slate-700 bg-[#090E1A] text-slate-300 hover:border-amber-500/50"
                          }`}
                        >
                          + {chip}
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    id="garcom-obs-item"
                    rows={2}
                    maxLength={200}
                    value={observacaoItem}
                    onChange={(e) => setObservacaoItem(e.target.value)}
                    placeholder='Ex: "Sem cebola", "Ponto da carne bem passado"...'
                    className="mt-2 w-full rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {/* Quantidade e Confirmar Item */}
                <div className="flex items-center gap-3 pt-1">
                  <div className="flex h-11 items-center rounded-xl border border-slate-800 bg-[#111827]">
                    <button
                      type="button"
                      onClick={() =>
                        setQuantidadeItem((q) => Math.max(1, q - 1))
                      }
                      aria-label="Diminuir quantidade"
                      className="flex h-11 w-10 items-center justify-center text-slate-300"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-7 text-center text-sm font-bold text-white">
                      {quantidadeItem}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantidadeItem((q) => Math.min(30, q + 1))
                      }
                      aria-label="Aumentar quantidade"
                      className="flex h-11 w-10 items-center justify-center text-emerald-400"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={gruposPendentes.length > 0}
                    onClick={handleAdicionarItemAoCarrinho}
                    className="flex h-11 flex-1 items-center justify-between rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <span>
                      {gruposPendentes.length > 0
                        ? "Escolha adicionais obrigatórios"
                        : "Adicionar ao Pedido"}
                    </span>
                    <span>
                      {formatCurrencyBRL(precoUnitarioAtual * quantidadeItem)}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar produto por nome ou descrição..."
                    className="h-10 w-full rounded-xl border border-slate-800 bg-[#111827] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {categorias.length > 0 ? (
                  <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setCategoriaAtivaId("todas")}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                        categoriaAtivaId === "todas"
                          ? "bg-emerald-500 text-slate-950"
                          : "border border-slate-800 bg-[#111827] text-slate-300"
                      }`}
                    >
                      Todos
                    </button>
                    {categorias.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoriaAtivaId(cat.id)}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                          categoriaAtivaId === cat.id
                            ? "bg-emerald-500 text-slate-950"
                            : "border border-slate-800 bg-[#111827] text-slate-300"
                        }`}
                      >
                        {cat.nome}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="grid gap-2 sm:grid-cols-2">
                  {produtosFiltrados.map((produto) => (
                    <button
                      key={produto.id}
                      type="button"
                      onClick={() => abrirPersonalizacao(produto)}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111827] p-3 text-left transition-colors hover:border-emerald-500/50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">
                          {produto.nome}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-emerald-400">
                          {formatCurrencyBRL(produto.preco)}
                          {produto.grupos_adicionais.length > 0 ? (
                            <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                              • personalizável
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                        <Plus className="h-4 w-4" />
                      </span>
                    </button>
                  ))}
                  {produtosFiltrados.length === 0 ? (
                    <p className="col-span-full py-8 text-center text-xs text-slate-500">
                      Nenhum produto encontrado para o filtro atual.
                    </p>
                  ) : null}
                </div>
              </div>
            )}
          </div>

          {/* Coluna Direita / Inferior: Carrinho do Pedido Assistido */}
          <aside className="flex w-full shrink-0 flex-col bg-[#111827]/50 lg:w-96">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-cyan-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  Resumo do Pedido ({carrinho.reduce((acc, i) => acc + i.quantidade, 0)})
                </span>
              </div>
              <span className="text-sm font-bold text-emerald-400">
                {formatCurrencyBRL(totalCarrinho)}
              </span>
            </div>

            <div className="max-h-52 flex-1 space-y-2 overflow-y-auto p-4 lg:max-h-none">
              {carrinho.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Toque em um item do cardápio para adicionar adicionais e
                  observações.
                </p>
              ) : (
                carrinho.map((item) => (
                  <div
                    key={item.localId}
                    className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-[#090E1A] p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-white">
                        <span className="text-emerald-400">
                          {item.quantidade}x
                        </span>{" "}
                        {item.produtoNome}
                      </p>
                      {item.adicionais.length > 0 ? (
                        <p className="mt-0.5 text-[11px] text-slate-400">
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
                        onClick={() =>
                          setCarrinho((prev) =>
                            prev.filter((c) => c.localId !== item.localId)
                          )
                        }
                        aria-label={`Remover ${item.produtoNome}`}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-950/50 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <footer className="space-y-3 border-t border-slate-800 bg-[#090E1A] p-4">
              <div>
                <label
                  htmlFor="garcom-obs-geral"
                  className="block text-[11px] font-medium text-slate-300"
                >
                  Observação Geral do Pedido (opcional)
                </label>
                <input
                  id="garcom-obs-geral"
                  type="text"
                  maxLength={250}
                  value={observacaoGeral}
                  onChange={(e) => setObservacaoGeral(e.target.value)}
                  placeholder="Ex: Entregar tudo junto, prioridade mesa..."
                  className="mt-1 h-10 w-full rounded-xl border border-slate-800 bg-[#111827] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <button
                type="button"
                disabled={isPending || carrinho.length === 0}
                onClick={handleEnviarPedido}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
              >
                <Send className="h-4 w-4" />
                <span>
                  {isPending
                    ? "Enviando pedido..."
                    : "Enviar Pedido para Cozinha"}
                </span>
              </button>
            </footer>
          </aside>
        </div>
      </div>
    </div>
  );
}
