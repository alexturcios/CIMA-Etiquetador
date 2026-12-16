/** De productos validados a etiquetas a imprimir. */
import { parsePrice } from './price';
import type { LabelData } from './render';
import type { Product } from './validate';

export interface Selection {
  selected: boolean;
  qty: number;
  /** Diseño de oferta a color. */
  offer?: boolean;
  /** Precio anterior (texto como se escribió), opcional. */
  before?: string;
  /** Fecha de vencimiento de la oferta (texto libre), opcional. */
  expiry?: string;
}

export interface LabelJob {
  /** Posición 1..N dentro del trabajo completo. */
  n: number;
  productId: string;
  data: LabelData;
}

export function toLabelData(p: Product, s?: Selection): LabelData {
  const c = p.code;
  const before = s?.offer && s.before ? parsePrice(s.before).value : null;
  return {
    ...(s?.offer
      ? { offer: { ...(before && before > (p.price ?? 0) ? { before } : {}), ...(s.expiry?.trim() ? { expiry: s.expiry.trim() } : {}) } }
      : {}),
    name: p.name,
    price: p.price ?? 0,
    ...(p.price === null ? { noPrice: true } : {}),
    unit: p.unit,
    barcode: c.kind === 'barcode' && c.symbology ? { symbology: c.symbology, code: c.code } : undefined,
    internalCode: c.kind === 'internal' || c.kind === 'invalid' ? c.code : undefined,
  };
}

/** Selección inicial: productos sin errores y con cantidad > 0. */
export function defaultSelection(p: Product): Selection {
  return { selected: !p.hasError && p.qty > 0, qty: Math.max(1, p.qty) };
}

/**
 * Expande la selección (en el orden de la lista) multiplicando por la cantidad de cada producto.
 * Con allowErrors, también se imprimen los productos con errores que estén marcados.
 */
export function expandJobs(products: Product[], sel: Record<string, Selection>, allowErrors = false): LabelJob[] {
  const jobs: LabelJob[] = [];
  for (const p of products) {
    const s = sel[p.id];
    if (!s?.selected || (p.hasError && !allowErrors)) continue;
    const data = toLabelData(p, s);
    for (let i = 0; i < s.qty; i++) jobs.push({ n: jobs.length + 1, productId: p.id, data });
  }
  return jobs;
}

/** Divide en lotes de `size`, empezando en la etiqueta `from` (1-based). */
export function batches<T>(items: T[], size: number, from = 1): { start: number; end: number; items: T[] }[] {
  const out: { start: number; end: number; items: T[] }[] = [];
  const s = Math.max(1, Math.floor(size) || 1);
  for (let i = Math.max(0, from - 1); i < items.length; i += s) {
    out.push({ start: i + 1, end: Math.min(items.length, i + s), items: items.slice(i, i + s) });
  }
  return out;
}
