/**
 * Ajuste del nombre del producto: hasta N líneas, reduce la letra hasta que quepa,
 * y como último recurso corta con "…".
 *
 * Independiente del canvas: recibe una función `measure(texto, tamaño)` que devuelve el ancho.
 */

export type Measure = (text: string, size: number) => number;

export interface FitOptions {
  maxWidth: number;
  maxLines: number;
  maxSize: number;
  minSize: number;
  /** Paso de reducción del tamaño (mismas unidades que size). */
  step: number;
  /** Compresión horizontal mínima permitida (1 = no comprimir). */
  minScaleX?: number;
  measure: Measure;
}

export interface FitResult {
  size: number;
  scaleX: number;
  lines: string[];
  truncated: boolean;
}

const ELLIPSIS = '…';

/** Parte el texto en líneas que quepan en `width` (con compresión scaleX). Divide palabras demasiado largas. */
export function wrapText(text: string, width: number, size: number, scaleX: number, measure: Measure): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const fits = (s: string) => measure(s, size) * scaleX <= width + 1e-6;
  const lines: string[] = [];
  let cur = '';
  for (let word of words) {
    const cand = cur ? `${cur} ${word}` : word;
    if (fits(cand)) {
      cur = cand;
      continue;
    }
    if (cur) {
      lines.push(cur);
      cur = '';
    }
    // palabra más ancha que la línea → partir por caracteres
    while (!fits(word)) {
      let i = word.length - 1;
      while (i > 1 && !fits(word.slice(0, i))) i--;
      lines.push(word.slice(0, i));
      word = word.slice(i);
    }
    cur = word;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function fitText(text: string, o: FitOptions): FitResult {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return { size: o.maxSize, scaleX: 1, lines: [], truncated: false };
  const minScale = Math.min(1, Math.max(0.5, o.minScaleX ?? 1));
  const scales: number[] = [1];
  for (let s = 0.95; s >= minScale - 1e-9; s -= 0.05) scales.push(Math.round(s * 100) / 100);

  for (let size = o.maxSize; size >= o.minSize - 1e-9; size -= o.step) {
    for (const sx of scales) {
      const lines = wrapText(clean, o.maxWidth, size, sx, o.measure);
      // no aceptar cortes de palabra a mitad si se puede evitar reduciendo
      const brokeWord = lines.join(' ').length !== clean.length;
      if (lines.length <= o.maxLines && !brokeWord) return { size, scaleX: sx, lines, truncated: false };
    }
  }

  // Último recurso: tamaño mínimo, compresión máxima, cortar con "…"
  const size = o.minSize;
  const sx = minScale;
  const lines = wrapText(clean, o.maxWidth, size, sx, o.measure);
  if (lines.length <= o.maxLines) return { size, scaleX: sx, lines, truncated: false };
  const kept = lines.slice(0, o.maxLines);
  let last = kept[kept.length - 1];
  const fits = (s: string) => o.measure(s, size) * sx <= o.maxWidth + 1e-6;
  while (last.length > 0 && !fits(last.trimEnd() + ELLIPSIS)) last = last.slice(0, -1);
  kept[kept.length - 1] = last.trimEnd() + ELLIPSIS;
  return { size, scaleX: sx, lines: kept, truncated: true };
}

/** Tamaño máximo (≤ maxSize) para que un texto de una línea quepa en `maxWidth`. */
export function fitSingleLine(text: string, maxWidth: number, maxSize: number, minSize: number, measure: Measure): number {
  const w = measure(text, maxSize);
  if (w <= maxWidth) return maxSize;
  // el ancho es proporcional al tamaño → estimar y luego ajustar hacia abajo
  let size = Math.max(minSize, (maxSize * maxWidth) / w);
  while (size > minSize && measure(text, size) > maxWidth) size -= Math.max(0.01, size * 0.01);
  return Math.max(minSize, size);
}
