"use client";

import {
  CheckCircle2,
  Download,
  ExternalLink,
  Plus,
  Printer,
  QrCode,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState, useTransition } from "react";
import { formatMesaLabel } from "@/features/mesa/format";
import { getPublicAppOrigin, normalizeAppOrigin } from "@/lib/app-url";
import { criarMesaAction, excluirMesaAction } from "../actions";
import type { MesaAdmin, MesasAdminBootstrapData } from "../types";
import { AdminNav } from "./AdminNav";

interface MesasAdminShellProps {
  initialData: MesasAdminBootstrapData;
}

export function MesasAdminShell({ initialData }: MesasAdminShellProps) {
  const [mesas, setMesas] = useState<MesaAdmin[]>(initialData.mesas);
  const [novaMesa, setNovaMesa] = useState("");
  const [origin, setOrigin] = useState(() => getPublicAppOrigin());
  const [qrPngByMesa, setQrPngByMesa] = useState<Record<string, string>>({});
  const [qrSvgByMesa, setQrSvgByMesa] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const { staff } = initialData;
  const isUnlimited = staff.limiteMesas >= 9999;
  const usoPercent = isUnlimited
    ? 10
    : Math.min(100, Math.round((mesas.length / staff.limiteMesas) * 100));
  const limiteAtingido = !isUnlimited && mesas.length >= staff.limiteMesas;

  useEffect(() => {
    const configured = normalizeAppOrigin(process.env.NEXT_PUBLIC_APP_URL);
    if (!configured && typeof window !== "undefined") {
      setOrigin(window.location.origin.replace(/\/+$/, ""));
    }
  }, []);

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const pngEntries: Record<string, string> = {};
      const svgEntries: Record<string, string> = {};

      for (const mesa of mesas) {
        const url = `${origin}/${staff.restauranteSlug}/mesa/${mesa.qr_code_token}`;
        const [png, svg] = await Promise.all([
          QRCode.toDataURL(url, {
            width: 512,
            margin: 1,
            color: { dark: "#090E1A", light: "#FFFFFF" },
          }),
          QRCode.toString(url, {
            type: "svg",
            margin: 1,
            color: { dark: "#090E1A", light: "#FFFFFF" },
          }),
        ]);
        pngEntries[mesa.id] = png;
        svgEntries[mesa.id] = svg;
      }

      if (active) {
        setQrPngByMesa(pngEntries);
        setQrSvgByMesa(svgEntries);
      }
    };

    void generateAll();
    return () => {
      active = false;
    };
  }, [mesas, origin, staff.restauranteSlug]);

  const handleCriarMesa = () => {
    if (!novaMesa.trim()) return;
    setErrorMsg(null);
    startTransition(async () => {
      const res = await criarMesaAction({ numeroIdentificador: novaMesa });
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Erro ao criar mesa.");
        return;
      }
      setMesas((prev) => [...prev, res.data!]);
      setNovaMesa("");
      setFeedback(`Mesa "${res.data.numero_identificador}" criada com QR Code exclusivo!`);
    });
  };

  const handleExcluirMesa = (mesaId: string) => {
    startTransition(async () => {
      const res = await excluirMesaAction({ mesaId });
      if (!res.ok) {
        setErrorMsg(res.error ?? "Erro ao remover mesa.");
        return;
      }
      setMesas((prev) => prev.filter((m) => m.id !== mesaId));
    });
  };

  const downloadFile = (contentUrl: string, filename: string) => {
    const link = document.createElement("a");
    link.href = contentUrl;
    link.download = filename;
    link.click();
  };

  const handleDownloadSvg = (mesa: MesaAdmin) => {
    const svg = qrSvgByMesa[mesa.id];
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    downloadFile(url, `comandax-mesa-${mesa.numero_identificador}.svg`);
    URL.revokeObjectURL(url);
  };

  return (
    <main className="space-y-6">
      <AdminNav />

      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5 print:hidden">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-cyan-400">
            {staff.restauranteNome} • Plano {staff.plano.toUpperCase()}
          </span>
          <h1 className="mt-1 text-2xl font-semibold text-white">
            Cadastro de Mesas &amp; Gerador de QR Codes
          </h1>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          disabled={mesas.length === 0}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          <Printer className="h-4 w-4" />
          <span>Imprimir / Exportar PDF em Lote</span>
        </button>
      </header>

      {/* Barra de Progresso do Limite do Plano */}
      <section className="rounded-2xl border border-slate-800 bg-[#111827] p-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-white">
              Uso de Mesas: {mesas.length} /{" "}
              {isUnlimited ? "Ilimitado" : staff.limiteMesas}
            </p>
            <p className="text-xs text-slate-400">
              Start: até 15 mesas • Pro: até 40 mesas • Enterprise: ilimitado
            </p>
          </div>

          {!isUnlimited ? (
            <Link
              href="/painel/admin/equipe"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Fazer Upgrade de Plano</span>
            </Link>
          ) : null}
        </div>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all ${
              limiteAtingido ? "bg-amber-500" : "bg-emerald-500"
            }`}
            style={{ width: `${usoPercent}%` }}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            value={novaMesa}
            disabled={limiteAtingido}
            onChange={(e) => setNovaMesa(e.target.value)}
            placeholder='Identificador da mesa (ex: "01", "Deck 04")'
            className="h-11 min-w-[240px] flex-1 rounded-xl border border-slate-800 bg-[#090E1A] px-3.5 text-sm text-white placeholder:text-slate-500 disabled:opacity-50"
          />
          <button
            type="button"
            disabled={isPending || limiteAtingido}
            onClick={handleCriarMesa}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>Adicionar Mesa</span>
          </button>
        </div>

        {feedback ? (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            {feedback}
          </p>
        ) : null}
        {errorMsg ? (
          <p className="mt-3 text-xs text-rose-300">{errorMsg}</p>
        ) : null}
      </section>

      {/* Preview e Impressão em Lote de Placas QR Code */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-6">
        {mesas.map((mesa) => {
          const qrPng = qrPngByMesa[mesa.id];
          const targetUrl = `${origin}/${staff.restauranteSlug}/mesa/${mesa.qr_code_token}`;

          return (
            <article
              key={mesa.id}
              className="flex flex-col items-center rounded-2xl border border-slate-800 bg-[#111827] p-5 text-center print:break-inside-avoid print:border-slate-300 print:bg-white print:text-slate-950"
            >
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400 print:text-slate-700">
                {staff.restauranteNome}
              </p>
              <h2 className="mt-1 text-2xl font-bold text-white print:text-slate-950">
                {formatMesaLabel(mesa.numero_identificador)}
              </h2>

              <div className="mt-4 flex h-48 w-48 items-center justify-center rounded-2xl bg-white p-3 shadow-inner">
                {qrPng ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrPng}
                    alt={`QR Code ${formatMesaLabel(mesa.numero_identificador)}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <QrCode className="h-12 w-12 text-slate-400 animate-pulse" />
                )}
              </div>

              <p className="mt-3 text-xs font-semibold text-cyan-300 print:text-slate-900">
                Aponte a câmera para pedir
              </p>
              <a
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-[10px] text-slate-400 underline decoration-slate-700 underline-offset-2 hover:text-emerald-400 print:text-slate-700 print:no-underline"
              >
                <span className="truncate">{targetUrl}</span>
                <ExternalLink className="h-3 w-3 shrink-0 print:hidden" />
              </a>

              <div className="mt-4 flex w-full items-center justify-center gap-2 print:hidden">
                {qrPng ? (
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        qrPng,
                        `comandax-mesa-${mesa.numero_identificador}.png`
                      )
                    }
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-700 bg-[#090E1A] px-2.5 text-[11px] font-semibold text-slate-200 hover:border-emerald-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PNG
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => handleDownloadSvg(mesa)}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-700 bg-[#090E1A] px-2.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  SVG
                </button>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleExcluirMesa(mesa.id)}
                  aria-label={`Remover Mesa ${mesa.numero_identificador}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#090E1A] text-slate-400 hover:border-rose-500/50 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
