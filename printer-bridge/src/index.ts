import { createClient } from "@supabase/supabase-js";
import {
  formatEscPosTicket,
  type EscPosTicketPayload,
  type PaperWidthMm,
} from "./escpos.js";
import {
  dispatchEscPosBuffer,
  type PrinterTransportConfig,
  type PrinterTransportMode,
} from "./transport.js";

interface FilaImpressaoRow {
  id: string;
  restaurante_id: string;
  pedido_id: string;
  setor_destino: "cozinha" | "bar" | "copa";
  payload_escpos: EscPosTicketPayload;
  status: "pendente" | "impresso" | "erro";
  tentativas: number;
}

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  }
  return value;
}

const SUPABASE_URL = getRequiredEnv("SUPABASE_URL");
const SUPABASE_ANON_KEY = getRequiredEnv("SUPABASE_ANON_KEY");
const TERMINAL_TOKEN = getRequiredEnv("COMANDAX_TERMINAL_TOKEN");
const RESTAURANTE_ID = getRequiredEnv("COMANDAX_RESTAURANTE_ID");

const PRINTER_SECTOR = (process.env.PRINTER_SECTOR ?? "todos").toLowerCase();
const PAPER_WIDTH_MM: PaperWidthMm =
  Number(process.env.PRINTER_PAPER_WIDTH_MM) === 58 ? 58 : 80;

const TRANSPORT_CONFIG: PrinterTransportConfig = {
  mode: (process.env.PRINTER_TRANSPORT as PrinterTransportMode) || "tcp",
  tcpHost: process.env.PRINTER_TCP_HOST || "192.168.0.100",
  tcpPort: Number(process.env.PRINTER_TCP_PORT || 9100),
  usbPath: process.env.PRINTER_USB_PATH || "/dev/usb/lp0",
  timeoutMs: 2500,
};

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  global: {
    headers: {
      Authorization: `Bearer ${TERMINAL_TOKEN}`,
    },
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

const inFlightJobs = new Set<string>();

async function processPrintJob(job: FilaImpressaoRow): Promise<void> {
  if (job.status !== "pendente") return;
  if (
    PRINTER_SECTOR !== "todos" &&
    job.setor_destino.toLowerCase() !== PRINTER_SECTOR
  ) {
    return;
  }
  if (inFlightJobs.has(job.id)) return;
  inFlightJobs.add(job.id);

  const startedAt = Date.now();

  try {
    const ticketBuffer = formatEscPosTicket(
      {
        ...job.payload_escpos,
        setor: job.setor_destino,
      },
      PAPER_WIDTH_MM
    );

    await dispatchEscPosBuffer(ticketBuffer, TRANSPORT_CONFIG);

    const { error: updateError } = await supabase
      .from("fila_impressao")
      .update({
        status: "impresso",
        tentativas: job.tentativas + 1,
        erro_detalhe: null,
        impresso_em: new Date().toISOString(),
      })
      .eq("id", job.id)
      .eq("restaurante_id", RESTAURANTE_ID);

    if (updateError) {
      console.error(
        `[Bridge] Impresso, mas falhou ao atualizar status (${job.id}):`,
        updateError.message
      );
      return;
    }

    console.log(
      `[Bridge] Cupom ${job.id} (${job.setor_destino}) impresso em ${
        Date.now() - startedAt
      }ms.`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro desconhecido";
    console.error(`[Bridge] Falha ao imprimir ${job.id}:`, message);

    await supabase
      .from("fila_impressao")
      .update({
        status: "erro",
        tentativas: job.tentativas + 1,
        erro_detalhe: message.slice(0, 300),
      })
      .eq("id", job.id)
      .eq("restaurante_id", RESTAURANTE_ID);
  } finally {
    inFlightJobs.delete(job.id);
  }
}

async function drainPendingJobs(): Promise<void> {
  const { data, error } = await supabase
    .from("fila_impressao")
    .select(
      "id, restaurante_id, pedido_id, setor_destino, payload_escpos, status, tentativas"
    )
    .eq("restaurante_id", RESTAURANTE_ID)
    .eq("status", "pendente")
    .order("created_at", { ascending: true })
    .limit(20);

  if (error) {
    console.error("[Bridge] Erro ao consultar fila inicial:", error.message);
    return;
  }

  for (const job of (data ?? []) as FilaImpressaoRow[]) {
    await processPrintJob(job);
  }
}

async function bootstrap(): Promise<void> {
  console.log(
    `[ComandaX Printer Bridge] Iniciando... Tenant=${RESTAURANTE_ID} | Bobina=${PAPER_WIDTH_MM}mm | Setor=${PRINTER_SECTOR} | Transporte=${TRANSPORT_CONFIG.mode}`
  );

  supabase.realtime.setAuth(TERMINAL_TOKEN);
  await drainPendingJobs();

  const channel = supabase
    .channel(`printer-bridge-${RESTAURANTE_ID}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "fila_impressao",
        filter: `restaurante_id=eq.${RESTAURANTE_ID}`,
      },
      (payload) => {
        const job = payload.new as FilaImpressaoRow;
        void processPrintJob(job);
      }
    )
    .subscribe((status) => {
      console.log(`[Bridge] Status Realtime: ${status}`);
    });

  const shutdown = async () => {
    console.log("[Bridge] Encerrando conexão Realtime...");
    await supabase.removeChannel(channel);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

void bootstrap();
