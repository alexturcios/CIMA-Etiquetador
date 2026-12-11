/**
 * Geometría de códigos EAN/UPC en MÓDULOS, obtenida de bwip-js (funciones ean13/ean8/upca/upce).
 * El dibujo lo hacemos nosotros para garantizar que cada barra mida un número ENTERO de puntos.
 */
import type { Symbology } from './gtin';
import { ean13, ean8, upca, upce, type DrawingContext, type RenderOptions } from 'bwip-js';

// Funciones por simbología (permiten al empaquetador descartar el resto de BWIPP)
const ENCODERS: Record<Symbology, (o: RenderOptions, d: DrawingContext<void>) => void> = { ean13, ean8, upca, upce };

export interface Bar {
  /** Inicio en módulos desde la primera barra. */
  x: number;
  /** Ancho en módulos (1–4). */
  w: number;
  /** Barra guía (baja más que las demás). */
  guard: boolean;
}

export interface HumanChar {
  ch: string;
  /** Centro en módulos (puede ser negativo: dígito dentro de la zona de silencio izquierda). */
  center: number;
  /** Dígito exterior (más pequeño), p.ej. primer/último dígito de UPC. */
  small: boolean;
}

export interface BarcodeGeometry {
  symbology: Symbology;
  text: string;
  bars: Bar[];
  /** Ancho de las barras (sin zonas de silencio) en módulos. */
  modules: number;
  quietLeft: number;
  quietRight: number;
  human: HumanChar[];
}

/** Zonas de silencio mínimas (GS1) en módulos. */
export const QUIET: Record<Symbology, [number, number]> = {
  ean13: [11, 7],
  ean8: [7, 7],
  upca: [9, 9],
  upce: [9, 7],
};

const cache = new Map<string, BarcodeGeometry>();

export function barcodeGeometry(symbology: Symbology, text: string): BarcodeGeometry {
  const key = symbology + ':' + text;
  const hit = cache.get(key);
  if (hit) return hit;

  const bars = captureBars(symbology, text);
  const last = bars[bars.length - 1];
  const modules = last.x + last.w;
  const [quietLeft, quietRight] = QUIET[symbology];
  const g: BarcodeGeometry = { symbology, text, bars, modules, quietLeft, quietRight, human: humanReadable(symbology, text, modules) };
  if (cache.size > 5000) cache.clear();
  cache.set(key, g);
  return g;
}

/**
 * Obtiene las barras con la API pública `render()` de bwip-js y un contexto de dibujo propio.
 * (En las versiones ESM de bwip-js el nombre `raw` corresponde a la simbología "raw", no a la
 * función de datos crudos, así que no se puede usar en el navegador.)
 *
 * A escala 1 cada módulo mide 1 unidad; bwip-js dibuja cada barra como una línea vertical
 * centrada (x = centro, lw = ancho). Las barras guía se dibujan más largas cuando hay texto.
 */
function captureBars(bcid: Symbology, text: string): Bar[] {
  const lines: { x: number; w: number; y: number }[] = [];
  const drawing: DrawingContext<void> = {
    setopts() {},
    scale: () => [1, 1],
    measure: (s, _f, fw, fh) => ({ width: fw * s.length, ascent: fh, descent: 0 }),
    init() {},
    line(x0, y0, _x1, y1, lw) {
      lines.push({ x: Math.floor(x0 - lw / 2 + 1e-9), w: Math.round(lw), y: Math.max(y0, y1) });
    },
    polygon() {
      throw new Error('bwip-js: se esperaban sólo barras');
    },
    hexagon() {},
    ellipse() {},
    fill() {},
    text() {},
    end() {},
  };
  ENCODERS[bcid]({ bcid, text, scale: 1, includetext: true }, drawing);
  if (!lines.length) throw new Error('bwip-js no devolvió barras');
  const x0 = lines[0].x;
  const minY = Math.min(...lines.map((l) => l.y));
  const bars = lines.map((l) => ({ x: l.x - x0, w: l.w, guard: l.y > minY }));
  // Comprobación: barras ordenadas, sin traslapes y de 1–4 módulos
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (b.w < 1 || b.w > 4 || (i > 0 && b.x < bars[i - 1].x + bars[i - 1].w + 1)) throw new Error('Geometría de barras inesperada');
  }
  return bars;
}

function humanReadable(sym: Symbology, t: string, modules: number): HumanChar[] {
  const h: HumanChar[] = [];
  const cell = (i: number, start: number) => start + 7 * i + 3.5;
  const push = (ch: string, center: number, small = false) => h.push({ ch, center, small });
  switch (sym) {
    case 'ean13':
      push(t[0], -4.5);
      for (let i = 0; i < 6; i++) push(t[1 + i], cell(i, 3));
      for (let i = 0; i < 6; i++) push(t[7 + i], cell(i, 50));
      break;
    case 'ean8':
      for (let i = 0; i < 4; i++) push(t[i], cell(i, 3));
      for (let i = 0; i < 4; i++) push(t[4 + i], cell(i, 36));
      break;
    case 'upca':
      push(t[0], -4.5, true);
      for (let i = 0; i < 5; i++) push(t[1 + i], cell(i, 10));
      for (let i = 0; i < 5; i++) push(t[6 + i], cell(i, 50));
      push(t[11], modules + 4.5, true);
      break;
    case 'upce':
      push(t[0], -4.5, true);
      for (let i = 0; i < 6; i++) push(t[1 + i], cell(i, 3));
      push(t[7], modules + 4, true);
      break;
  }
  return h;
}

/** Ancho total (zonas de silencio incluidas) en módulos. */
export function totalModules(g: BarcodeGeometry): number {
  return g.quietLeft + g.modules + g.quietRight;
}
