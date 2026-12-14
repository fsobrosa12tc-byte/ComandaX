"use client";

import Image from "next/image";
import { ArrowLeftRight, Plus, Search, UtensilsCrossed, X } from "lucide-react";
import { useMemo, useState } from "react";
import { formatCurrencyBRL, formatMesaLabel } from "../format";
import type { CategoriaPublica, ProdutoComAdicionais } from "../types";

interface CardapioTabProps {
  categorias: CategoriaPublica[];
  produtos: ProdutoComAdicionais[];
  mesaNumero: string;
  restauranteNome: string;
  onSelectProduto: (produto: ProdutoComAdicionais) => void;
  onAbrirTrocaMesa: () => void;
}

export function CardapioTab({
  categorias,
  produtos,
  mesaNumero,
  restauranteNome,
  onSelectProduto,
  onAbrirTrocaMesa,
}: CardapioTabProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategoriaId, setActiveCategoriaId] = useState<string>("todas");

  const filteredProdutos = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return produtos.filter((produto) => {
      const matchesCategory =
        activeCategoriaId === "todas" ||
        produto.categoria_id === activeCategoriaId;
      if (!matchesCategory) return false;
      if (!query) return true;
      return (
        produto.nome.toLowerCase().includes(query) ||
        (produto.descricao?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [activeCategoriaId, produtos, searchTerm]);

  return (
    <div className="flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-[#090E1A]/95 px-4 pb-3 pt-4 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {restauranteNome}
            </p>
            <p className="text-[11px] text-slate-400">
              Peça direto para a cozinha em 3 cliques
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onAbrirTrocaMesa}
              title="Trocar de Mesa"
              className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-cyan-300 transition-colors hover:border-cyan-500/50"
            >
              <ArrowLeftRight className="h-3 w-3" />
              <span>Trocar</span>
            </button>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {formatMesaLabel(mesaNumero)}
            </span>
          </div>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar prato, bebida ou porção..."
            aria-label="Buscar no cardápio"
            className="h-11 w-full rounded-xl border border-slate-800 bg-[#111827] pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          {searchTerm ? (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              aria-label="Limpar busca"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {categorias.length > 0 ? (
          <nav
            aria-label="Categorias do cardápio"
            className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar"
          >
            <button
              type="button"
              onClick={() => setActiveCategoriaId("todas")}
              className={`min-h-9 shrink-0 rounded-full px-3.5 text-xs font-medium transition-colors ${
                activeCategoriaId === "todas"
                  ? "bg-emerald-500 text-slate-950"
                  : "border border-slate-800 bg-[#111827] text-slate-300"
              }`}
            >
              Todos
            </button>
            {categorias.map((categoria) => (
              <button
                key={categoria.id}
                type="button"
                onClick={() => setActiveCategoriaId(categoria.id)}
                className={`min-h-9 shrink-0 rounded-full px-3.5 text-xs font-medium transition-colors ${
                  activeCategoriaId === categoria.id
                    ? "bg-emerald-500 text-slate-950"
                    : "border border-slate-800 bg-[#111827] text-slate-300"
                }`}
              >
                {categoria.nome}
              </button>
            ))}
          </nav>
        ) : null}
      </header>

      <section className="space-y-3 px-4 py-4">
        {filteredProdutos.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center">
            <UtensilsCrossed className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              Nenhum item encontrado
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tente buscar por outro termo ou selecione outra categoria.
            </p>
          </div>
        ) : (
          filteredProdutos.map((produto) => {
            const indisponivel = !produto.disponivel;
            return (
              <button
                key={produto.id}
                type="button"
                disabled={indisponivel}
                onClick={() => onSelectProduto(produto)}
                className={`flex w-full items-stretch gap-3 rounded-2xl border p-3 text-left transition-colors ${
                  indisponivel
                    ? "border-slate-800/70 bg-[#111827]/50 opacity-60"
                    : "border-slate-800 bg-[#111827] active:border-emerald-500/60"
                }`}
              >
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-900">
                  {produto.foto_url ? (
                    <Image
                      src={produto.foto_url}
                      alt={produto.nome}
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-600">
                      <UtensilsCrossed className="h-6 w-6" />
                    </div>
                  )}
                  {indisponivel ? (
                    <span className="absolute inset-x-1 bottom-1 rounded-md bg-slate-950/90 px-1.5 py-0.5 text-center text-[10px] font-semibold uppercase tracking-wide text-amber-400">
                      Esgotado
                    </span>
                  ) : null}
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between">
                  <div>
                    <h3 className="line-clamp-1 text-sm font-semibold text-white">
                      {produto.nome}
                    </h3>
                    {produto.descricao ? (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                        {produto.descricao}
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-emerald-400">
                      {formatCurrencyBRL(produto.preco)}
                    </span>
                    {indisponivel ? (
                      <span className="text-[11px] font-medium text-amber-400">
                        Indisponível
                      </span>
                    ) : (
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                        <Plus className="h-4 w-4" />
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </section>
    </div>
  );
}
