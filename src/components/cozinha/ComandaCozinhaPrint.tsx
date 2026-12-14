"use client";

import { Printer, X } from "lucide-react";
import type { PedidoKanban, SetorFiltroCozinha } from "@/features/cozinha/types";
import { formatMesaLabel, formatNumeroPedido } from "@/features/mesa/format";
import { escapeHtml, printHtmlInHiddenIframe } from "@/lib/print/iframe-print";
import type { FormatoImpressaoCozinha } from "@/types/database.types";

function getSetorTitulo(setorFiltro: SetorFiltroCozinha): string {
  if (setorFiltro === "bar_copa") return "BAR / COPA";
  return "COZINHA";
}

function getPageCss(formato: FormatoImpressaoCozinha): string {
  if (formato === "58mm") {
    return `
      @page { size: 58mm auto; margin: 2mm; }
      body { width: 52mm; margin: 0 auto; font-size: 11px; }
    `;
  }
  if (formato === "a4") {
    return `
      @page { size: A4 portrait; margin: 14mm; }
      body { max-width: 175mm; margin: 0 auto; font-size: 14px; }
    `;
  }
  return `
    @page { size: 80mm auto; margin: 3mm; }
    body { width: 72mm; margin: 0 auto; font-size: 12px; }
  `;
}

export function buildComandaCozinhaHtml(params: {
  pedido: PedidoKanban;
  restauranteNome: string;
  formato: FormatoImpressaoCozinha;
  setorFiltro?: SetorFiltroCozinha;
}): string {
  const { pedido, restauranteNome, formato, setorFiltro = "todos" } = params;

  const itensFiltrados = pedido.itens.filter((item) => {
    if (setorFiltro === "cozinha") return item.setor_impressao === "cozinha";
    if (setorFiltro === "bar_copa") {
      return item.setor_impressao === "bar" || item.setor_impressao === "copa";
    }
    return true;
  });

  const itensParaImprimir =
    itensFiltrados.length > 0 ? itensFiltrados : pedido.itens;

  const mesaTitulo = formatMesaLabel(pedido.mesa_numero).toUpperCase();
  const numeroPedidoStr = formatNumeroPedido(
    pedido.numero_pedido_dia,
    pedido.numero_sequencial
  ).toUpperCase();
  const origemStr = pedido.lancado_por_garcom_id
    ? "Garçom (Assistido)"
    : "Autoatendimento QR";

  const dataHoraPedido = new Date(pedido.created_at).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const horaEmissao = new Date().toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const itensHtml = itensParaImprimir
    .map((item) => {
      const adicionaisHtml = item.adicionais
        .map(
          (add) =>
            `<div class="add">+ ${escapeHtml(add)}</div>`
        )
        .join("");
      const obsHtml = item.observacao?.trim()
        ? `<div class="obs-box">OBS: ${escapeHtml(
            item.observacao.trim().toUpperCase()
          )}</div>`
        : "";
      return `
        <div class="item">
          <div class="item-title">${item.quantidade}x ${escapeHtml(
            item.produto_nome.toUpperCase()
          )}</div>
          ${adicionaisHtml}
          ${obsHtml}
        </div>
      `;
    })
    .join("");

  const obsGeralHtml = pedido.observacao_geral?.trim()
    ? `<div class="obs-geral">OBS GERAL: ${escapeHtml(
        pedido.observacao_geral.trim().toUpperCase()
      )}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(mesaTitulo)} - ${escapeHtml(numeroPedidoStr)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      background: #ffffff;
      color: #000000;
      font-family: "Courier New", Courier, monospace;
      line-height: 1.35;
      padding: 4px 0;
    }
    ${getPageCss(formato)}
    .center { text-align: center; }
    .rest-name { font-size: 1.05em; font-weight: 800; letter-spacing: 0.4px; }
    .sector-banner {
      margin-top: 4px;
      font-size: 0.92em;
      font-weight: 800;
      letter-spacing: 0.5px;
    }
    .hero-box {
      margin: 8px 0;
      border: 2.5px solid #000000;
      padding: 7px 6px;
      text-align: center;
    }
    .mesa-big {
      font-size: 1.75em;
      font-weight: 900;
      line-height: 1.1;
    }
    .pedido-num {
      margin-top: 4px;
      display: inline-block;
      background: #000000;
      color: #ffffff;
      padding: 2px 8px;
      font-size: 1.15em;
      font-weight: 900;
      letter-spacing: 0.5px;
    }
    .meta {
      font-size: 0.9em;
      margin: 6px 0;
    }
    .meta-row { margin: 2px 0; }
    .double-line {
      font-size: 0.85em;
      font-weight: 700;
      letter-spacing: -0.5px;
      overflow: hidden;
      white-space: nowrap;
      margin: 6px 0;
    }
    .item {
      margin-bottom: 9px;
      padding-bottom: 6px;
      border-bottom: 1px dashed #444444;
    }
    .item:last-child { border-bottom: none; margin-bottom: 4px; }
    .item-title {
      font-size: 1.12em;
      font-weight: 900;
    }
    .add {
      padding-left: 10px;
      font-size: 0.95em;
      font-weight: 700;
      margin-top: 2px;
    }
    .obs-box {
      margin-top: 4px;
      padding: 3px 6px;
      background: #000000;
      color: #ffffff;
      font-weight: 900;
      font-size: 0.95em;
      border-left: 4px solid #000000;
    }
    .obs-geral {
      margin: 8px 0;
      padding: 5px 6px;
      border: 2px solid #000000;
      font-weight: 900;
      font-size: 0.98em;
    }
    .footer {
      margin-top: 8px;
      border-top: 1px solid #000000;
      padding-top: 5px;
      text-align: center;
      font-size: 0.82em;
      font-weight: 700;
    }
    @media print {
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  </style>
</head>
<body>
  <div class="center">
    <div class="rest-name">${escapeHtml(restauranteNome.toUpperCase())}</div>
    <div class="sector-banner">*** COMANDA DE PRODUÇÃO • ${getSetorTitulo(
      setorFiltro
    )} ***</div>
  </div>

  <div class="hero-box">
    <div class="mesa-big">${escapeHtml(mesaTitulo)}</div>
    <div class="pedido-num">${escapeHtml(numeroPedidoStr)}</div>
  </div>

  <div class="meta">
    <div class="meta-row"><strong>DATA/HORA:</strong> ${escapeHtml(dataHoraPedido)}</div>
    <div class="meta-row"><strong>ORIGEM:</strong> ${escapeHtml(origemStr)}</div>
    ${
      pedido.cliente_nome_opcional?.trim()
        ? `<div class="meta-row"><strong>CLIENTE:</strong> ${escapeHtml(
            pedido.cliente_nome_opcional.trim()
          )}</div>`
        : ""
    }
  </div>

  <div class="double-line">========================================</div>

  <div class="items">
    ${itensHtml}
  </div>

  ${obsGeralHtml}

  <div class="double-line">========================================</div>

  <div class="footer">
    ComandaX • Marks AI • Emitido às ${escapeHtml(horaEmissao)}
  </div>
</body>
</html>`;
}

export function printComandaCozinhaIframe(params: {
  pedido: PedidoKanban;
  restauranteNome: string;
  formato: FormatoImpressaoCozinha;
  setorFiltro?: SetorFiltroCozinha;
}): void {
  const html = buildComandaCozinhaHtml(params);
  printHtmlInHiddenIframe(html);
}

interface ComandaImpressaoModalProps {
  pedido: PedidoKanban;
  restauranteNome: string;
  formato: FormatoImpressaoCozinha;
  setorFiltro?: SetorFiltroCozinha;
  onClose: () => void;
}

export function ComandaImpressaoModal({
  pedido,
  restauranteNome,
  formato,
  setorFiltro = "todos",
  onClose,
}: ComandaImpressaoModalProps) {
  const mesaTitulo = formatMesaLabel(pedido.mesa_numero).toUpperCase();
  const numeroPedidoStr = formatNumeroPedido(
    pedido.numero_pedido_dia,
    pedido.numero_sequencial
  ).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Impressão ${numeroPedidoStr}`}
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#090E1A] shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Pré-visualização de Impressão ({formato.toUpperCase()})
            </h3>
            <p className="text-[11px] text-slate-400">
              {mesaTitulo} • {numeroPedidoStr}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pré-visualização"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-[#111827] text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto bg-slate-900/70 p-4">
          <div className="mx-auto max-w-[300px] rounded-lg bg-white p-4 font-mono text-xs text-black shadow-lg">
            <div className="text-center">
              <p className="font-bold">{restauranteNome.toUpperCase()}</p>
              <p className="mt-0.5 text-[11px] font-bold">
                *** COMANDA DE PRODUÇÃO • {getSetorTitulo(setorFiltro)} ***
              </p>
            </div>

            <div className="my-2.5 border-2 border-black p-2 text-center">
              <p className="text-lg font-black leading-tight">{mesaTitulo}</p>
              <span className="mt-1 inline-block bg-black px-2 py-0.5 text-sm font-black text-white">
                {numeroPedidoStr}
              </span>
            </div>

            <div className="space-y-0.5 text-[11px]">
              <p>
                <strong>HORA:</strong>{" "}
                {new Date(pedido.created_at).toLocaleString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                })}
              </p>
              <p>
                <strong>ORIGEM:</strong>{" "}
                {pedido.lancado_por_garcom_id
                  ? "Garçom (Assistido)"
                  : "Autoatendimento QR"}
              </p>
              {pedido.cliente_nome_opcional ? (
                <p>
                  <strong>CLIENTE:</strong> {pedido.cliente_nome_opcional}
                </p>
              ) : null}
            </div>

            <p className="my-2 overflow-hidden whitespace-nowrap font-bold">
              ====================================
            </p>

            <div className="space-y-2.5">
              {pedido.itens.map((item) => (
                <div
                  key={item.id}
                  className="border-b border-dashed border-neutral-400 pb-2 last:border-none"
                >
                  <p className="text-sm font-black">
                    {item.quantidade}x {item.produto_nome.toUpperCase()}
                  </p>
                  {item.adicionais.map((add, idx) => (
                    <p key={idx} className="pl-2.5 text-[11px] font-bold">
                      + {add}
                    </p>
                  ))}
                  {item.observacao ? (
                    <p className="mt-1 bg-black px-2 py-0.5 text-[11px] font-black text-white">
                      OBS: {item.observacao.toUpperCase()}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>

            {pedido.observacao_geral ? (
              <p className="mt-2 border-2 border-black px-2 py-1 text-[11px] font-black">
                OBS GERAL: {pedido.observacao_geral.toUpperCase()}
              </p>
            ) : null}

            <p className="mt-3 border-t border-black pt-1.5 text-center text-[10px] font-bold">
              ComandaX • Marks AI
            </p>
          </div>
        </div>

        <footer className="flex items-center gap-2 border-t border-slate-800 px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              printComandaCozinhaIframe({
                pedido,
                restauranteNome,
                formato,
                setorFiltro,
              });
              onClose();
            }}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            <Printer className="h-4 w-4" />
            <span>Imprimir Comanda ({formato.toUpperCase()})</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
