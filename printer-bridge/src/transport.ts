import { writeFile } from "node:fs/promises";
import net from "node:net";

export type PrinterTransportMode = "tcp" | "usb" | "dry-run";

export interface PrinterTransportConfig {
  mode: PrinterTransportMode;
  tcpHost: string;
  tcpPort: number;
  usbPath: string;
  timeoutMs?: number;
}

function sendViaTcp(
  payload: Buffer,
  host: string,
  port: number,
  timeoutMs: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve();
    };

    socket.setTimeout(timeoutMs);
    socket.once("timeout", () =>
      finish(new Error(`Timeout TCP ao conectar em ${host}:${port}`))
    );
    socket.once("error", (err) => finish(err));

    socket.connect(port, host, () => {
      socket.write(payload, (writeErr) => {
        if (writeErr) {
          finish(writeErr);
          return;
        }
        socket.end(() => finish());
      });
    });
  });
}

async function sendViaUsb(payload: Buffer, devicePath: string): Promise<void> {
  if (!devicePath) {
    throw new Error("PRINTER_USB_PATH não configurado.");
  }
  await writeFile(devicePath, payload);
}

export async function dispatchEscPosBuffer(
  buffer: Buffer,
  config: PrinterTransportConfig
): Promise<void> {
  const timeoutMs = config.timeoutMs ?? 2500;

  if (config.mode === "dry-run") {
    console.log("\n[ComandaX Printer Bridge :: DRY-RUN ESC/POS]");
    console.log(buffer.toString("ascii"));
    return;
  }

  if (config.mode === "usb") {
    await sendViaUsb(buffer, config.usbPath);
    return;
  }

  await sendViaTcp(buffer, config.tcpHost, config.tcpPort, timeoutMs);
}
