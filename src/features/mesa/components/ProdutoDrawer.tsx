"use client";

import Image from "next/image";
import { Check, Minus, Plus, UtensilsCrossed, X } from "lucide-react";
import { useMemo, useState } from "react";
import { formatCurrencyBRL } from "../format";
import type {
  AdicionalSelecionado,
  ItemCarrinhoLocal,
  ProdutoComAdicionais,
} from "../types";

const QUICK_OBS_SUGGESTIONS = [
  "Sem cebola",
  "Sem picles",
  "Sem tomate",
  "Sem molho",
  "Bem passado",
  "Tirar ingrediente",
];

interface ProdutoDrawerProps {
  produto: ProdutoComAdicionais;
  clienteNome: string;
  onChangeClienteNome: (nome: string) => void;
  onClose: () => void;
  onConfirm: (item: ItemCarrinhoLocal) => void;
}

export function ProdutoDrawer({
  produto,
  clienteNome,
  onChangeClienteNome,
  onClose,
  onConfirm,
}: ProdutoDrawerProps) {
  const [quantidade, setQuantidade] = useState(1);
  const [observacao, setObservacao] = useState("");
  const [selecoesPorGrupo, setSelecoesPorGrupo] = useState<
    Record<string, string[]>
  >({});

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
    const result: AdicionalSelecionado[] = [];
    for (const grupo of produto.grupos_adicionais) {
      const ids = selecoesPorGrupo[grupo.id] ?? [];
      for (const item of grupo.itens) {
        if (ids.includes(item.id)) {
          result.push({
            grupo_id: grupo.id,
            grupo_nome: grupo.nome,
            item_id: item.id,
            nome: item.nome,
            preco_adicional: item.preco_adicional,
          });
        }
      }
    }
    return result;
  }, [produto.grupos_adicionais, selecoesPorGrupo]);

  const gruposPendentes = useMemo(() => {
    return produto.grupos_adicionais.filter((grupo) => {
      const count = (selecoesPorGrupo[grupo.id] ?? []).length;
      return count < grupo.min_escolhas;
    });
  }, [produto.grupos_adicionais, selecoesPorGrupo]);

  const somaAdicionais = useMemo(
    () =>
      adicionaisSelecionados.reduce((acc, item) => acc + item.preco_adicional, 0),
    [adicionaisSelecionados]
  );

  const precoUnitarioComAdicionais = produto.preco + somaAdicionais;
  const totalItem = precoUnitarioComAdicionais * quantidade;
  const canConfirm = gruposPendentes.length === 0;

  const handleConfirm = () => {
    if (!canConfirm) return;
    onConfirm({
      localId: `${produto.id}-${Date.now()}`,
      produtoId: produto.id,
      produtoNome: produto.nome,
      precoBase: produto.preco,
      quantidade,
      adicionais: adicionaisSelecionados,
      observacaoItem: observacao.trim(),
      precoUnitarioComAdicionais,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Personalizar ${produto.nome}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-[428px] flex-col rounded-t-3xl border-t border-slate-800 bg-[#090E1A]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="truncate pr-3 text-base font-semibold text-white">
            {produto.nome}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do item"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-3.5">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#111827]">
              {produto.foto_url ? (
                <Image
                  src={produto.foto_url}
                  alt={produto.nome}
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-600">
                  <UtensilsCrossed className="h-6 w-6" />
                </div>
              )}
            </div>
            <div>
              {produto.descricao ? (
                <p className="text-xs leading-relaxed text-slate-400">
                  {produto.descricao}
                </p>
              ) : null}
              <p className="mt-1.5 text-base font-semibold text-emerald-400">
                {formatCurrencyBRL(produto.preco)}
              </p>
            </div>
          </div>

          {produto.grupos_adicionais.map((grupo) => {
            const selecionados = selecoesPorGrupo[grupo.id] ?? [];
            const obrigatorio = grupo.min_escolhas > 0;
            const satisfeito = selecionados.length >= grupo.min_escolhas;

            return (
              <div
                key={grupo.id}
                className="rounded-2xl border border-slate-800 bg-[#111827] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      {grupo.nome}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {grupo.max_escolhas === 1
                        ? "Escolha 1 opção"
                        : `Escolha até ${grupo.max_escolhas} opções`}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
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

                <div className="mt-3 space-y-2">
                  {grupo.itens
                    .filter((item) => item.disponivel)
                    .map((item) => {
                      const isSelected = selecionados.includes(item.id);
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
                          className={`flex min-h-11 w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                            isSelected
                              ? "border-emerald-500 bg-emerald-500/10 text-white"
                              : "border-slate-800 bg-[#090E1A] text-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                                isSelected
                                  ? "border-emerald-500 bg-emerald-500 text-slate-950"
                                  : "border-slate-600"
                              }`}
                            >
                              {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                            </span>
                            <span>{item.nome}</span>
                          </div>
                          {item.preco_adicional > 0 ? (
                            <span className="text-xs font-medium text-emerald-400">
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

          <div className="space-y-3">
            <div>
              <label
                htmlFor="observacao-item"
                className="block text-xs font-medium text-slate-300"
              >
                Observações para a cozinha (opcional)
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {QUICK_OBS_SUGGESTIONS.map((chip) => {
                  const ativo = observacao
                    .toLowerCase()
                    .includes(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() =>
                        setObservacao((prev) => {
                          const trimmed = prev.trim();
                          if (
                            trimmed.toLowerCase().includes(chip.toLowerCase())
                          ) {
                            return prev;
                          }
                          return trimmed ? `${trimmed}, ${chip}` : chip;
                        })
                      }
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        ativo
                          ? "border-amber-600/70 bg-amber-950/60 text-amber-300"
                          : "border-slate-700 bg-[#111827] text-slate-300 hover:border-amber-500/40"
                      }`}
                    >
                      + {chip}
                    </button>
                  );
                })}
              </div>
              <textarea
                id="observacao-item"
                rows={2}
                maxLength={200}
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder='Ex: "Sem cebola", "Sem picles", "Tirar ingrediente"'
                className="mt-2 w-full rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cliente-primeiro-nome"
                className="block text-xs font-medium text-slate-300"
              >
                Seu primeiro nome (opcional — ajuda na entrega na mesa)
              </label>
              <input
                id="cliente-primeiro-nome"
                type="text"
                maxLength={60}
                value={clienteNome}
                onChange={(e) => onChangeClienteNome(e.target.value)}
                placeholder="Ex: Ana"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-800 bg-[#111827] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <footer className="border-t border-slate-800 bg-[#090E1A] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 items-center rounded-xl border border-slate-800 bg-[#111827]">
              <button
                type="button"
                aria-label="Diminuir quantidade"
                onClick={() => setQuantidade((q) => Math.max(1, q - 1))}
                className="flex h-12 w-11 items-center justify-center text-slate-300"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-7 text-center text-sm font-semibold text-white">
                {quantidade}
              </span>
              <button
                type="button"
                aria-label="Aumentar quantidade"
                onClick={() => setQuantidade((q) => Math.min(20, q + 1))}
                className="flex h-12 w-11 items-center justify-center text-emerald-400"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!canConfirm}
              onClick={handleConfirm}
              className="flex h-12 flex-1 items-center justify-between rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition-colors active:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
            >
              <span>{canConfirm ? "Adicionar" : "Escolha obrigatórios"}</span>
              <span>{formatCurrencyBRL(totalItem)}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
