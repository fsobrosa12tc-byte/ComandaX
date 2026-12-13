"use client";

import Image from "next/image";
import { Plus, Sparkles, UtensilsCrossed } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { EnrichedUpsellSuggestion } from "@/services/ai/schemas";
import { formatCurrencyBRL } from "../format";
import type {
  CategoriaPublica,
  ItemCarrinhoLocal,
  ProdutoComAdicionais,
} from "../types";

interface UpsellChefCardProps {
  restauranteId: string;
  iaUpsellAtiva: boolean;
  carrinho: ItemCarrinhoLocal[];
  produtos: ProdutoComAdicionais[];
  categorias: CategoriaPublica[];
  onAddOneClick: (produto: ProdutoComAdicionais) => void;
}

export function UpsellChefCard({
  restauranteId,
  iaUpsellAtiva,
  carrinho,
  produtos,
  categorias,
  onAddOneClick,
}: UpsellChefCardProps) {
  const [suggestions, setSuggestions] = useState<EnrichedUpsellSuggestion[]>(
    []
  );
  const [isLoading, setIsLoading] = useState(false);

  const categoriaNomeMap = useMemo(
    () => new Map(categorias.map((c) => [c.id, c.nome])),
    [categorias]
  );

  const produtoMap = useMemo(
    () => new Map(produtos.map((p) => [p.id, p])),
    [produtos]
  );

  const cartSignature = useMemo(
    () =>
      carrinho
        .map((item) => item.produtoId)
        .sort()
        .join("|"),
    [carrinho]
  );

  useEffect(() => {
    // Trava silenciosa no cliente (reforçada no servidor)
    if (!iaUpsellAtiva || carrinho.length === 0) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);

    const payload = {
      restauranteId,
      itensCarrinho: carrinho.map((item) => ({
        produtoId: item.produtoId,
        nome: item.produtoNome,
        preco: item.precoBase,
        quantidade: item.quantidade,
        tagsCombinacao: produtoMap.get(item.produtoId)?.tags_combinacao ?? [],
      })),
      produtosDisponiveis: produtos
        .filter((p) => p.disponivel)
        .slice(0, 40)
        .map((p) => ({
          produtoId: p.id,
          nome: p.nome,
          preco: p.preco,
          categoriaNome: categoriaNomeMap.get(p.categoria_id),
          destinoImpressao: p.destino_impressao,
          tagsCombinacao: p.tags_combinacao,
          imagemUrl: p.imagem_url,
        })),
    };

    fetch("/api/ai/upsell", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            enabled?: boolean;
            suggestions?: EnrichedUpsellSuggestion[];
          } | null
        ) => {
          if (!data || !data.enabled || !Array.isArray(data.suggestions)) {
            setSuggestions([]);
            return;
          }
          setSuggestions(data.suggestions.slice(0, 2));
        }
      )
      .catch(() => {
        // Falha silenciosa — nunca atrapalha o checkout do cliente
        setSuggestions([]);
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartSignature, iaUpsellAtiva, restauranteId]);

  if (!iaUpsellAtiva || carrinho.length === 0) {
    return null;
  }

  if (!isLoading && suggestions.length === 0) {
    return null;
  }

  return (
    <div className="border-b border-cyan-500/20 bg-gradient-to-r from-cyan-500/10 via-[#111827] to-emerald-500/10 px-4 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
        <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
        <span>Sugestão do Chef IA para harmonizar seu pedido</span>
      </div>

      {isLoading ? (
        <div className="mt-2 h-14 w-full animate-pulse rounded-xl bg-slate-800/70" />
      ) : (
        <div className="mt-2 space-y-2">
          {suggestions.map((suggestion) => {
            const fullProduct = produtoMap.get(suggestion.produtoId);
            if (!fullProduct || !fullProduct.disponivel) return null;

            return (
              <div
                key={suggestion.produtoId}
                className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-[#090E1A]/90 p-2 shadow-sm shadow-cyan-500/10"
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#111827]">
                  {suggestion.imagemUrl ? (
                    <Image
                      src={suggestion.imagemUrl}
                      alt={suggestion.nome}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-600">
                      <UtensilsCrossed className="h-4 w-4" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[11px] leading-snug text-slate-200">
                    {suggestion.mensagemPersuasiva}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-emerald-400">
                    + {formatCurrencyBRL(suggestion.preco)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onAddOneClick(fullProduct)}
                  className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 px-2.5 py-2 text-[11px] font-semibold text-slate-950 transition-transform active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Adicionar</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
