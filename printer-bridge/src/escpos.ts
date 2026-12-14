export type PaperWidthMm = 58 | 80;

export interface EscPosTicketItem {
  quantidade: number;
  nome: string;
  adicionais?: string[];
  observacao?: string | null;
}

export interface EscPosTicketPayload {
  mesa: string;
  numeroPedidoDia?: number | null;
  horario?: string;
  clienteNome?: string | null;
  setor?: "cozinha" | "bar" | "copa";
  observacaoGeral?: string | null;
  itens: EscPosTicketItem[];
}

const ESC = 0x1b;
const GS = 0x1d;

export const CMD = {
  INIT: Buffer.from([ESC, 0x40]),
  ALIGN_LEFT: Buffer.from([ESC, 0x61, 0x00]),
  ALIGN_CENTER: Buffer.from([ESC, 0x61, 0x01]),
  BOLD_ON: Buffer.from([ESC, 0x45, 0x01]),
  BOLD_OFF: Buffer.from([ESC, 0x45, 0x00]),
  DOUBLE_SIZE_ON: Buffer.from([GS, 0x21, 0x11]),
  DOUBLE_SIZE_OFF: Buffer.from([GS, 0x21, 0x00]),
  INVERT_ON: Buffer.from([GS, 0x42, 0x01]),
  INVERT_OFF: Buffer.from([GS, 0x42, 0x00]),
  FEED_AND_CUT: Buffer.from([ESC, 0x64, 0x04, GS, 0x56, 0x42, 0x00]),
};

function normalizeThermalText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E\n]/g, "");
}

function line(text: string): Buffer {
  return Buffer.from(`${normalizeThermalText(text)}\n`, "ascii");
}

function wrapText(text: string, maxCols: number): string[] {
  const words = normalizeThermalText(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCols) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function formatEscPosTicket(
  payload: EscPosTicketPayload,
  paperWidthMm: PaperWidthMm = 80
): Buffer {
  const cols = paperWidthMm === 58 ? 32 : 48;
  const divider = "-".repeat(cols);
  const doubleDivider = "=".repeat(cols);

  const horarioDate = payload.horario ? new Date(payload.horario) : new Date();
  const horarioStr = Number.isNaN(horarioDate.getTime())
    ? new Date().toLocaleTimeString("pt-BR")
    : horarioDate.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

  const setorLabel = (payload.setor ?? "cozinha").toUpperCase();

  const chunks: Buffer[] = [
    CMD.INIT,
    CMD.ALIGN_CENTER,
    CMD.INVERT_ON,
    CMD.BOLD_ON,
    line(`  COMANDAX - ${setorLabel}  `),
    CMD.INVERT_OFF,
    CMD.BOLD_OFF,
    line(doubleDivider),
    CMD.DOUBLE_SIZE_ON,
    CMD.BOLD_ON,
    line(`MESA ${payload.mesa}`),
    ...(typeof payload.numeroPedidoDia === "number" &&
    payload.numeroPedidoDia > 0
      ? [
          line(
            `#PEDIDO N ${String(payload.numeroPedidoDia).padStart(3, "0")}`
          ),
        ]
      : []),
    CMD.DOUBLE_SIZE_OFF,
    CMD.BOLD_OFF,
    line(`HORARIO: ${horarioStr}`),
  ];

  if (payload.clienteNome?.trim()) {
    chunks.push(CMD.BOLD_ON);
    chunks.push(line(`CLIENTE: ${payload.clienteNome.trim()}`));
    chunks.push(CMD.BOLD_OFF);
  }

  chunks.push(CMD.ALIGN_LEFT);
  if (payload.observacaoGeral?.trim()) {
    chunks.push(CMD.BOLD_ON);
    for (const wrapped of wrapText(
      `OBS GERAL: ${payload.observacaoGeral.trim()}`,
      cols
    )) {
      chunks.push(line(wrapped));
    }
    chunks.push(CMD.BOLD_OFF);
  }

  chunks.push(line(divider));

  for (const item of payload.itens) {
    chunks.push(CMD.BOLD_ON);
    for (const wrapped of wrapText(`${item.quantidade}x ${item.nome}`, cols)) {
      chunks.push(line(wrapped));
    }
    chunks.push(CMD.BOLD_OFF);

    if (item.adicionais && item.adicionais.length > 0) {
      chunks.push(CMD.BOLD_ON);
      for (const add of item.adicionais) {
        for (const wrapped of wrapText(`  + ${add}`, cols)) {
          chunks.push(line(wrapped));
        }
      }
      chunks.push(CMD.BOLD_OFF);
    }

    if (item.observacao?.trim()) {
      chunks.push(CMD.BOLD_ON);
      for (const wrapped of wrapText(
        `  >>> OBS: ${item.observacao.trim()}`,
        cols
      )) {
        chunks.push(line(wrapped));
      }
      chunks.push(CMD.BOLD_OFF);
    }

    chunks.push(line(""));
  }

  if (payload.observacaoGeral?.trim()) {
    chunks.push(CMD.BOLD_ON);
    for (const wrapped of wrapText(
      `OBS GERAL: ${payload.observacaoGeral.trim()}`,
      cols
    )) {
      chunks.push(line(wrapped));
    }
    chunks.push(CMD.BOLD_OFF);
  }

  chunks.push(line(divider));
  chunks.push(CMD.ALIGN_CENTER);
  chunks.push(line("DOCUMENTO NAO FISCAL - CONTROLE INTERNO"));
  chunks.push(CMD.FEED_AND_CUT);

  return Buffer.concat(chunks);
}
