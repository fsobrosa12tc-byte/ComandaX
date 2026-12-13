"use client";

import {
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useState, useTransition } from "react";
import { formatCurrencyBRL } from "@/features/mesa/format";
import { createClient } from "@/lib/supabase/client";
import {
  criarCategoriaAction,
  criarGrupoAdicionalAction,
  criarItemAdicionalAction,
  excluirProdutoAction,
  salvarProdutoAction,
  toggleDisponibilidadeProdutoAction,
} from "../actions";
import type {
  CardapioAdminBootstrapData,
  CategoriaAdmin,
  ProdutoAdmin,
  SetorImpressao,
} from "../types";
import { AdminNav } from "./AdminNav";

interface CardapioAdminShellProps {
  initialData: CardapioAdminBootstrapData;
}

export function CardapioAdminShell({ initialData }: CardapioAdminShellProps) {
  const [categorias, setCategorias] = useState<CategoriaAdmin[]>(
    initialData.categorias
  );
  const [produtos, setProdutos] = useState<ProdutoAdmin[]>(
    initialData.produtos
  );
  const [novaCategoria, setNovaCategoria] = useState("");

  // Form de produto
  const [prodNome, setProdNome] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodPreco, setProdPreco] = useState("");
  const [prodCategoriaId, setProdCategoriaId] = useState(
    initialData.categorias[0]?.id ?? ""
  );
  const [prodSetor, setProdSetor] = useState<SetorImpressao>("cozinha");
  const [prodTags, setProdTags] = useState("");
  const [prodImagemUrl, setProdImagemUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  // Form rápido de grupo/item adicional
  const [grupoProdutoId, setGrupoProdutoId] = useState(
    initialData.produtos[0]?.id ?? ""
  );
  const [grupoNome, setGrupoNome] = useState("");
  const [grupoMin, setGrupoMin] = useState("0");
  const [grupoMax, setGrupoMax] = useState("1");
  const [itemGrupoId, setItemGrupoId] = useState(
    initialData.gruposAdicionais[0]?.id ?? ""
  );
  const [itemAddNome, setItemAddNome] = useState("");
  const [itemAddPreco, setItemAddPreco] = useState("0");

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleUploadFoto = async (file: File) => {
    setUploadingImage(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${initialData.staff.restauranteId}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("cardapio")
        .upload(filePath, file, { upsert: true });

      if (error) {
        setErrorMsg(
          "Falha no upload para o bucket 'cardapio'. Você também pode colar uma URL HTTPS."
        );
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("cardapio").getPublicUrl(filePath);
      setProdImagemUrl(publicUrl);
      setFeedback("Foto enviada para o Supabase Storage!");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCriarCategoria = () => {
    if (!novaCategoria.trim()) return;
    setErrorMsg(null);
    startTransition(async () => {
      const res = await criarCategoriaAction({ nome: novaCategoria });
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao criar categoria.");
        return;
      }
      setCategorias((prev) => [...prev, res.data!]);
      if (!prodCategoriaId) setProdCategoriaId(res.data.id);
      setNovaCategoria("");
      setFeedback(`Categoria "${res.data.nome}" criada.`);
    });
  };

  const handleSalvarProduto = () => {
    setErrorMsg(null);
    const precoNum = Number(prodPreco.replace(",", "."));
    if (!Number.isFinite(precoNum) || precoNum < 0) {
      setErrorMsg("Informe um preço válido.");
      return;
    }

    startTransition(async () => {
      const res = await salvarProdutoAction({
        categoriaId: prodCategoriaId,
        nome: prodNome,
        descricao: prodDesc,
        preco: precoNum,
        imagemUrl: prodImagemUrl || null,
        destinoImpressao: prodSetor,
        tagsCombinacao: prodTags.split(","),
      });

      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao salvar produto.");
        return;
      }

      setProdutos((prev) => [...prev, res.data!]);
      setProdNome("");
      setProdDesc("");
      setProdPreco("");
      setProdTags("");
      setProdImagemUrl("");
      setFeedback(`Produto "${res.data.nome}" publicado no cardápio!`);
    });
  };

  const handleToggleDisponivel = (produto: ProdutoAdmin) => {
    const novoStatus = !produto.disponivel;
    setProdutos((prev) =>
      prev.map((p) =>
        p.id === produto.id ? { ...p, disponivel: novoStatus } : p
      )
    );
    startTransition(async () => {
      const res = await toggleDisponibilidadeProdutoAction({
        produtoId: produto.id,
        disponivel: novoStatus,
      });
      if (!res.ok) {
        setProdutos((prev) =>
          prev.map((p) =>
            p.id === produto.id ? { ...p, disponivel: produto.disponivel } : p
          )
        );
        setErrorMsg(res.error ?? "Erro ao pausar item.");
        return;
      }
      setFeedback(
        novoStatus
          ? `"${produto.nome}" reativado em tempo real nas mesas.`
          : `"${produto.nome}" pausado como ESGOTADO em tempo real.`
      );
    });
  };

  const handleExcluirProduto = (produtoId: string) => {
    startTransition(async () => {
      const res = await excluirProdutoAction({ produtoId });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao excluir produto.");
        return;
      }
      setProdutos((prev) => prev.filter((p) => p.id !== produtoId));
      setFeedback("Produto removido.");
    });
  };

  const handleCriarGrupo = () => {
    if (!grupoProdutoId || !grupoNome.trim()) return;
    startTransition(async () => {
      const res = await criarGrupoAdicionalAction({
        produtoId: grupoProdutoId,
        nome: grupoNome,
        minEscolhas: Number(grupoMin) || 0,
        maxEscolhas: Number(grupoMax) || 1,
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao criar grupo.");
        return;
      }
      setGrupoNome("");
      setFeedback("Grupo de adicionais criado!");
    });
  };

  const handleCriarItemAdicional = () => {
    if (!itemGrupoId || !itemAddNome.trim()) return;
    startTransition(async () => {
      const res = await criarItemAdicionalAction({
        grupoAdicionalId: itemGrupoId,
        nome: itemAddNome,
        precoAcrescimo: Number(itemAddPreco.replace(",", ".")) || 0,
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao criar opção adicional.");
        return;
      }
      setItemAddNome("");
      setItemAddPreco("0");
      setFeedback("Opção adicional cadastrada!");
    });
  };

  return (
    <main className="space-y-6">
      <AdminNav />

      <header className="border-b border-slate-800 pb-5">
        <span className="text-xs font-medium uppercase tracking-wider text-emerald-400">
          {initialData.staff.restauranteNome} • Gestão de Cardápio
        </span>
        <h1 className="mt-1 text-2xl font-semibold text-white">
          Cardápio Digital &amp; Pausa Rápida (1 Clique)
        </h1>
      </header>

      {feedback ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Formulários de Cadastro */}
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-[#111827] p-4">
            <h2 className="text-sm font-semibold text-white">Nova Categoria</h2>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={novaCategoria}
                onChange={(e) => setNovaCategoria(e.target.value)}
                placeholder="Ex: Burgers, Bebidas, Porções"
                className="h-10 flex-1 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={isPending}
                onClick={handleCriarCategoria}
                className="inline-flex h-10 items-center gap-1 rounded-xl bg-emerald-500 px-3 text-xs font-semibold text-slate-950"
              >
                <Plus className="h-4 w-4" />
                Criar
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#111827] p-4">
            <h2 className="text-sm font-semibold text-white">Novo Produto</h2>

            <select
              value={prodCategoriaId}
              onChange={(e) => setProdCategoriaId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
            >
              <option value="">Selecione a categoria</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={prodNome}
              onChange={(e) => setProdNome(e.target.value)}
              placeholder="Nome do produto"
              className="h-10 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
            />

            <textarea
              rows={2}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Descrição curta apetitosa"
              className="w-full rounded-xl border border-slate-800 bg-[#090E1A] p-3 text-xs text-white"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={prodPreco}
                onChange={(e) => setProdPreco(e.target.value)}
                placeholder="Preço (ex: 29,90)"
                className="h-10 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
              />
              <select
                value={prodSetor}
                onChange={(e) => setProdSetor(e.target.value as SetorImpressao)}
                className="h-10 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
              >
                <option value="cozinha">Impressora: Cozinha</option>
                <option value="bar">Impressora: Bar</option>
                <option value="copa">Impressora: Copa</option>
              </select>
            </div>

            <input
              type="text"
              value={prodTags}
              onChange={(e) => setProdTags(e.target.value)}
              placeholder="Tags para Chef IA (ex: burger, batata, chopp)"
              className="h-10 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
            />

            <div className="space-y-2">
              <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-[#090E1A] text-xs text-slate-300 hover:border-cyan-500">
                <Upload className="h-3.5 w-3.5 text-cyan-400" />
                <span>
                  {uploadingImage
                    ? "Enviando foto..."
                    : "Upload Foto (Supabase Storage)"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadFoto(file);
                  }}
                />
              </label>
              <input
                type="url"
                value={prodImagemUrl}
                onChange={(e) => setProdImagemUrl(e.target.value)}
                placeholder="Ou cole URL HTTPS da imagem"
                className="h-9 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-slate-300"
              />
            </div>

            <button
              type="button"
              disabled={isPending}
              onClick={handleSalvarProduto}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              <span>Publicar Produto</span>
            </button>
          </div>

          {/* Grupos de Adicionais */}
          <div className="space-y-2.5 rounded-2xl border border-slate-800 bg-[#111827] p-4">
            <h2 className="text-sm font-semibold text-white">
              Grupos &amp; Opções de Adicionais
            </h2>
            <select
              value={grupoProdutoId}
              onChange={(e) => setGrupoProdutoId(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
            >
              <option value="">Produto alvo</option>
              {produtos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={grupoNome}
                onChange={(e) => setGrupoNome(e.target.value)}
                placeholder="Nome grupo"
                className="col-span-2 h-9 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
              />
              <button
                type="button"
                disabled={isPending}
                onClick={handleCriarGrupo}
                className="h-9 rounded-xl bg-cyan-500 text-xs font-semibold text-slate-950"
              >
                + Grupo
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                value={grupoMin}
                onChange={(e) => setGrupoMin(e.target.value)}
                placeholder="Mín escolhas"
                className="h-9 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
              />
              <input
                type="number"
                min={1}
                value={grupoMax}
                onChange={(e) => setGrupoMax(e.target.value)}
                placeholder="Máx escolhas"
                className="h-9 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
              />
            </div>

            {initialData.gruposAdicionais.length > 0 ? (
              <div className="space-y-2 border-t border-slate-800 pt-2.5">
                <select
                  value={itemGrupoId}
                  onChange={(e) => setItemGrupoId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
                >
                  {initialData.gruposAdicionais.map((g) => (
                    <option key={g.id} value={g.id}>
                      Grupo: {g.nome}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={itemAddNome}
                    onChange={(e) => setItemAddNome(e.target.value)}
                    placeholder="Ex: Bacon"
                    className="h-9 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={itemAddPreco}
                    onChange={(e) => setItemAddPreco(e.target.value)}
                    placeholder="+ R$ 4,00"
                    className="h-9 rounded-xl border border-slate-800 bg-[#090E1A] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleCriarItemAdicional}
                    className="h-9 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-xs font-semibold text-emerald-300"
                  >
                    + Opção
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* Listagem com Switch 1-Clique Pausar Item Esgotado */}
        <section className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Itens do Cardápio ({produtos.length})
            </h2>
            <span className="text-xs text-slate-400">
              Pausa sincronizada em tempo real no QR Code da mesa
            </span>
          </div>

          {produtos.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
              Cadastre uma categoria e o primeiro item ao lado.
            </div>
          ) : (
            <div className="space-y-2.5">
              {produtos.map((produto) => (
                <div
                  key={produto.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#111827] p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-white">
                        {produto.nome}
                      </p>
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-cyan-300">
                        {produto.destino_impressao}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-emerald-400">
                      {formatCurrencyBRL(produto.preco)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleToggleDisponivel(produto)}
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        produto.disponivel
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-amber-500/15 hover:border-amber-500/40 hover:text-amber-300"
                          : "border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-emerald-500/15"
                      }`}
                    >
                      {produto.disponivel ? (
                        <>
                          <PauseCircle className="h-4 w-4" />
                          <span>Pausar Item Esgotado</span>
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-4 w-4" />
                          <span>Reativar Item</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleExcluirProduto(produto.id)}
                      aria-label={`Excluir ${produto.nome}`}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#090E1A] text-slate-400 hover:border-rose-500/50 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
