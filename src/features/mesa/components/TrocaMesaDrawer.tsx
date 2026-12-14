"use client";

import { ArrowLeftRight, Check, Loader2, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { formatMesaLabel } from "../format";

interface MesaLivreOption {
  id: string;
  numero_identificador: string;
}

interface TrocaMesaDrawerProps {
  restauranteId: string;
  slug: string;
  mesaAtualId: string;
  mesaAtualNumero: string;
  qrToken: string;
  onClose: () => void;
  onSuccess: (mesaDestinoNumero: string) => void;
}

export function TrocaMesaDrawer({
  restauranteId,
  slug,
  mesaAtualId,
  mesaAtualNumero,
  qrToken,
  onClose,
  onSuccess,
}: TrocaMesaDrawerProps) {
  const [mesasLivres, setMesasLivres] = useState<MesaLivreOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedId, setSelectedId] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const carregarMesasLivres = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams({
        restauranteId,
        slug,
        excludeMesaId: mesaAtualId,
      });
      const res = await fetch(`/api/mesa/livres?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        mesas?: MesaLivreOption[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMessage(data.error ?? "Erro ao carregar mesas disponíveis.");
        setMesasLivres([]);
        return;
      }
      const list = data.mesas ?? [];
      setMesasLivres(list);
      setSelectedId((prev) =>
        list.some((m) => m.id === prev) ? prev : (list[0]?.id ?? "")
      );
    } catch {
      setErrorMessage("Falha de conexão ao buscar mesas livres.");
    } finally {
      setLoading(false);
    }
  }, [mesaAtualId, restauranteId, slug]);

  useEffect(() => {
    void carregarMesasLivres();
  }, [carregarMesasLivres]);

  const selectedMesa = mesasLivres.find((m) => m.id === selectedId) ?? null;

  const handleConfirmarTroca = async () => {
    if (!selectedMesa) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/mesa/solicitar-troca", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          restauranteId,
          slug,
          mesaId: mesaAtualId,
          qrToken,
          mesaDestinoId: selectedMesa.id,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        data?: { mesaDestinoNumero: string };
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setErrorMessage(
          payload.error ?? "Não foi possível solicitar a troca agora."
        );
        void carregarMesasLivres();
        return;
      }
      onSuccess(
        payload.data?.mesaDestinoNumero ?? selectedMesa.numero_identificador
      );
    } catch {
      setErrorMessage("Falha de comunicação ao enviar solicitação.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Solicitar troca de mesa"
    >
      <div className="flex max-h-[88vh] w-full max-w-[428px] flex-col rounded-t-3xl border-t border-slate-800 bg-[#090E1A]">
        <header className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <ArrowLeftRight className="h-4 w-4 text-cyan-400" />
              <span>Trocar de Mesa</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Você está na{" "}
              <strong className="text-slate-200">
                {formatMesaLabel(mesaAtualNumero)}
              </strong>
              . Seus pedidos serão mantidos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar troca de mesa"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-300">
              Mesas livres disponíveis agora
            </p>
            <button
              type="button"
              onClick={() => void carregarMesasLivres()}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-cyan-300 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${loading ? "animate-spin" : ""}`}
              />
              <span>Atualizar</span>
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-[#111827] py-10 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              <span>Buscando mesas livres...</span>
            </div>
          ) : mesasLivres.length === 0 ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-center text-xs leading-relaxed text-amber-200">
              No momento todas as outras mesas estão ocupadas. Chame o garçom se
              precisar de ajuda.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {mesasLivres.map((opcao) => {
                const isSelected = selectedId === opcao.id;
                return (
                  <button
                    key={opcao.id}
                    type="button"
                    onClick={() => setSelectedId(opcao.id)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-500/15 text-white"
                        : "border-slate-800 bg-[#111827] text-slate-300"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {formatMesaLabel(opcao.numero_identificador)}
                      </p>
                      <p className="text-[11px] text-emerald-400">Livre</p>
                    </div>
                    {isSelected ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}

          {errorMessage ? (
            <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMessage}
            </p>
          ) : null}
        </div>

        <footer className="border-t border-slate-800 bg-[#090E1A] px-5 py-4">
          <button
            type="button"
            disabled={submitting || loading || !selectedMesa}
            onClick={() => void handleConfirmarTroca()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition-colors active:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
          >
            <ArrowLeftRight className="h-4 w-4" />
            <span>
              {submitting
                ? "Enviando solicitação..."
                : selectedMesa
                  ? `Solicitar Troca para ${formatMesaLabel(
                      selectedMesa.numero_identificador
                    )}`
                  : "Selecione uma mesa livre"}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}
