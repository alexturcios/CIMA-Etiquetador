/**
 * Transporte de datos crudos (ZPL/TSPL) hacia la impresora.
 * Hoy sólo "Descargar archivo". Los demás quedan como esqueleto para cuando se conozca el modelo:
 *  - WebUSB: navigator.usb.requestDevice({ filters: [{ vendorId }] }) → transferOut al endpoint bulk OUT
 *  - Web Serial: navigator.serial.requestPort() → port.open({ baudRate }) → writer.write(bytes)
 *  - Ayudante local: POST http://localhost:PUERTO/print con el cuerpo crudo (p.ej. un servicio que reenvía a 9100/RAW)
 */
import { downloadBlob } from './types';

export interface PrintTransport {
  id: TransportId;
  name: string;
  /** ¿Se puede usar en este navegador/entorno? */
  available(): boolean;
  /** Motivo por el que no está disponible (para mostrar en la interfaz). */
  note?: string;
  send(data: Uint8Array, filename: string): Promise<void>;
}

export type TransportId = 'download' | 'webusb' | 'webserial' | 'helper';

export class DownloadTransport implements PrintTransport {
  id = 'download' as const;
  name = 'Descargar archivo';
  available() {
    return true;
  }
  async send(data: Uint8Array, filename: string) {
    downloadBlob(new Blob([data as BlobPart], { type: 'application/octet-stream' }), filename);
  }
}

class NotYet implements PrintTransport {
  constructor(
    public id: TransportId,
    public name: string,
    public note: string,
  ) {}
  available() {
    return false;
  }
  async send(): Promise<void> {
    throw new Error(`${this.name}: aún no implementado (pendiente de conocer el modelo de impresora).`);
  }
}

export const TRANSPORTS: PrintTransport[] = [
  new DownloadTransport(),
  new NotYet('webusb', 'USB directo (WebUSB)', 'Pendiente: requiere conocer el modelo (vendorId) y Chrome/Edge.'),
  new NotYet('webserial', 'Puerto serie / Bluetooth (Web Serial)', 'Pendiente: para impresoras por COM/Bluetooth.'),
  new NotYet('helper', 'Ayudante local (localhost)', 'Pendiente: pequeño servicio local que reenvía a la impresora (RAW/9100).'),
];
