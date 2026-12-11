import type { LabelConfig } from '../config';
import type { LabelJob } from '../lib/labels';

export interface PrintOptions {
  /** Progreso de preparación (etiquetas listas / total). */
  onProgress?: (done: number, total: number) => void;
  /** Nombre base para archivos descargados. */
  fileBase?: string;
  /** Mensaje del transporte al terminar (p.ej. "Enviado a Rongta RP310"). */
  onResult?: (msg: string) => void;
}

/** Interfaz común de todos los "drivers" de impresión. */
export interface PrintDriver {
  id: DriverId;
  name: string;
  description: string;
  render(labels: LabelJob[], config: LabelConfig, opts?: PrintOptions): Promise<void>;
}

export type DriverId = 'browser' | 'pdf' | 'simulator' | 'zpl' | 'tspl';

/** Cede el hilo para que la interfaz pueda pintar el progreso. */
export const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

export function timestamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
