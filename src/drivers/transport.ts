/**
 * Transporte de datos crudos (ZPL/TSPL) hacia la impresora.
 *  - download: descarga el archivo .zpl/.prn
 *  - helper:   ayudante local de Windows (public/ayudante/) → cola de impresión RAW o red :9100
 *  - serial:   Web Serial (Chrome/Edge) para impresoras que aparecen como puerto COM / Bluetooth
 *
 * WebUSB no se usa: en Windows el driver de la impresora toma el puerto USB y el navegador no puede abrirlo.
 */
import type { LabelConfig } from '../config';
import { downloadBlob } from './types';

export type TransportId = 'download' | 'helper' | 'serial';

export interface PrintTransport {
  id: TransportId;
  name: string;
  send(data: Uint8Array, filename: string): Promise<string>;
}

export const TRANSPORT_NAMES: Record<TransportId, string> = {
  download: 'Descargar archivo',
  helper: 'Enviar con el ayudante (Windows)',
  serial: 'Puerto serie / Bluetooth (Web Serial)',
};

export function serialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

// ---------------------------------------------------------------- descarga

export class DownloadTransport implements PrintTransport {
  id = 'download' as const;
  name = TRANSPORT_NAMES.download;
  async send(data: Uint8Array, filename: string) {
    downloadBlob(new Blob([data as BlobPart], { type: 'application/octet-stream' }), filename);
    return `Archivo descargado: ${filename}`;
  }
}

// ---------------------------------------------------------------- ayudante local

export interface HelperStatus {
  ok: boolean;
  version: string;
  printers: string[];
}

export async function helperStatus(url: string, timeoutMs = 2500): Promise<HelperStatus | null> {
  try {
    const r = await fetch(`${url.replace(/\/$/, '')}/status`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    const j = (await r.json()) as HelperStatus;
    return { ...j, printers: Array.isArray(j.printers) ? j.printers : j.printers ? [String(j.printers)] : [] };
  } catch {
    return null;
  }
}

export class HelperTransport implements PrintTransport {
  id = 'helper' as const;
  name = TRANSPORT_NAMES.helper;
  constructor(private raw: LabelConfig['raw']) {}

  async send(data: Uint8Array, filename: string) {
    const { helperUrl, printerName, netHost } = this.raw;
    const q = new URLSearchParams({ doc: filename });
    if (netHost.trim()) {
      const [h, p] = netHost.trim().split(':');
      q.set('host', h);
      if (p) q.set('port', p);
    } else if (printerName) q.set('printer', printerName);
    else throw new Error('Elija la impresora en "Enviar a".');
    let r: Response;
    try {
      r = await fetch(`${helperUrl.replace(/\/$/, '')}/print?${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: data as BodyInit,
      });
    } catch {
      throw new Error('No hay conexión con el ayudante. ¿Está abierta la ventana "Ayudante de impresión CIMA"?');
    }
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; target?: string; bytes?: number };
    if (!r.ok || !j.ok) throw new Error(j.error ?? `El ayudante respondió ${r.status}`);
    return `Enviado a ${j.target} (${(j.bytes ?? data.length).toLocaleString('es-HN')} bytes)`;
  }
}

// ---------------------------------------------------------------- Web Serial

interface SerialPortLike {
  open(o: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
  getInfo(): { usbVendorId?: number; usbProductId?: number };
}
interface SerialLike {
  getPorts(): Promise<SerialPortLike[]>;
  requestPort(): Promise<SerialPortLike>;
}
const serial = () => (navigator as unknown as { serial: SerialLike }).serial;

/** Pide al usuario un puerto (debe llamarse desde un clic). */
export async function chooseSerialPort(): Promise<string> {
  const p = await serial().requestPort();
  return describePort(p);
}

export async function currentSerialPort(): Promise<string | null> {
  if (!serialSupported()) return null;
  const ports = await serial().getPorts();
  return ports.length ? describePort(ports[ports.length - 1]) : null;
}

function describePort(p: SerialPortLike): string {
  const i = p.getInfo();
  return i.usbVendorId ? `USB ${i.usbVendorId.toString(16).padStart(4, '0')}:${(i.usbProductId ?? 0).toString(16).padStart(4, '0')}` : 'Puerto serie';
}

export class SerialTransport implements PrintTransport {
  id = 'serial' as const;
  name = TRANSPORT_NAMES.serial;
  constructor(private baud: number) {}

  async send(data: Uint8Array) {
    if (!serialSupported()) throw new Error('Este navegador no tiene Web Serial (use Chrome o Edge).');
    const ports = await serial().getPorts();
    const port = ports[ports.length - 1] ?? (await serial().requestPort());
    await port.open({ baudRate: this.baud });
    try {
      const w = port.writable!.getWriter();
      // en trozos para no saturar el búfer de impresoras por Bluetooth
      for (let i = 0; i < data.length; i += 4096) await w.write(data.subarray(i, i + 4096));
      await w.close();
    } finally {
      await port.close().catch(() => undefined);
    }
    return `Enviado por puerto serie (${data.length.toLocaleString('es-HN')} bytes)`;
  }
}

export function transportFor(cfg: LabelConfig): PrintTransport {
  switch (cfg.raw.transport) {
    case 'helper':
      return new HelperTransport(cfg.raw);
    case 'serial':
      return new SerialTransport(cfg.raw.serialBaud);
    default:
      return new DownloadTransport();
  }
}
