/** Geometría de hojas de etiquetas (Avery 5160 y similares). Todo en mm. */
import type { LabelConfig } from '../config';

export interface SlotPos {
  /** 1 … cols × rows, de izquierda a derecha y de arriba abajo (como en la hoja). */
  n: number;
  x: number;
  y: number;
}

export const perSheet = (cfg: LabelConfig) => cfg.sheet.cols * cfg.sheet.rows;

/** Posición de la esquina superior izquierda de la etiqueta n (1-based), con la corrección de la impresora. */
export function slotPos(cfg: LabelConfig, n: number): SlotPos {
  const s = cfg.sheet;
  const i = n - 1;
  const c = i % s.cols;
  const r = Math.floor(i / s.cols);
  return { n, x: s.marginLeftMm + c * s.pitchXMm + s.offsetXmm, y: s.marginTopMm + r * s.pitchYMm + s.offsetYmm };
}

export interface SheetPage<T> {
  /** Una entrada por posición de la hoja; null = posición vacía (ya usada o sin etiqueta). */
  slots: (T | null)[];
}

/**
 * Reparte las etiquetas en hojas. `start` es la primera posición libre de la primera hoja (1-based),
 * para aprovechar hojas a medio usar.
 */
export function paginate<T>(items: T[], start: number, per: number): SheetPage<T>[] {
  const first = Math.max(1, Math.min(per, Math.round(start) || 1));
  const pages: SheetPage<T>[] = [];
  let k = 0;
  let pos = first - 1;
  while (k < items.length) {
    const slots: (T | null)[] = new Array(per).fill(null);
    for (; pos < per && k < items.length; pos++) slots[pos] = items[k++];
    pages.push({ slots });
    pos = 0;
  }
  return pages;
}

/** Cuántas etiquetas caben en `sheets` hojas empezando en la posición `start` de la primera. */
export function capacity(sheets: number, start: number, per: number): number {
  return Math.max(1, sheets * per - (Math.max(1, Math.min(per, start)) - 1));
}

/** Comprobaciones del formato: que las etiquetas no se salgan del papel ni se encimen. */
export function sheetWarnings(cfg: LabelConfig): string[] {
  const s = cfg.sheet;
  const w: string[] = [];
  if (s.pitchXMm < cfg.widthMm - 0.01) w.push('Las columnas se enciman: el paso horizontal es menor que el ancho de la etiqueta.');
  if (s.pitchYMm < cfg.heightMm - 0.01) w.push('Las filas se enciman: el paso vertical es menor que el alto de la etiqueta.');
  const right = s.marginLeftMm + (s.cols - 1) * s.pitchXMm + cfg.widthMm;
  const bottom = s.marginTopMm + (s.rows - 1) * s.pitchYMm + cfg.heightMm;
  if (right > s.paperWMm + 0.01) w.push('La última columna se sale del papel.');
  if (bottom > s.paperHMm + 0.01) w.push('La última fila se sale del papel.');
  return w;
}
