/**
 * ZplDriver (Zebra y compatibles). Dos modos:
 *  - bitmap: la etiqueta completa como gráfico ^GFA (idéntico al simulador). Recomendado.
 *  - nativo: texto con fuente ^A0 y código de barras nativo (^BE/^B8/^BU); más liviano, aspecto aproximado.
 */
import { labelDots, moduleDots, type LabelConfig } from '../config';
import { packRows, type Bitmap } from '../lib/bitmap';
import type { LabelJob } from '../lib/labels';
import { canvasMeasure, layoutLabel, renderForPrinter, type FontMeasure, type LabelData } from '../lib/render';
import { transportFor } from './transport';
import { timestamp, yieldToUi, type PrintDriver, type PrintOptions } from './types';

// ---------------------------------------------------------------- compresión ZPL (ACS)

const RUN_LOW = 'GHIJKLMNOPQRSTUVWXY'; // 1..19
const RUN_HIGH = 'ghijklmnopqrstuvwxyz'; // 20..400 (de 20 en 20)

function runPrefix(n: number): string {
  let s = '';
  while (n >= 400) {
    s += 'z';
    n -= 400;
  }
  if (n >= 20) {
    s += RUN_HIGH[Math.floor(n / 20) - 1];
    n %= 20;
  }
  if (n > 0) s += RUN_LOW[n - 1];
  return s;
}

/** Codifica filas hexadecimales con la compresión ASCII de Zebra (":" fila repetida, "," resto en 0). */
export function zplCompressHex(bytes: Uint8Array, bytesPerRow: number): string {
  const out: string[] = [];
  let prev = '';
  for (let y = 0; y * bytesPerRow < bytes.length; y++) {
    let hex = '';
    for (let i = 0; i < bytesPerRow; i++) hex += bytes[y * bytesPerRow + i].toString(16).padStart(2, '0').toUpperCase();
    if (hex === prev && y > 0) {
      out.push(':');
      continue;
    }
    prev = hex;
    const trimmed = hex.replace(/0+$/, '');
    if (!trimmed) {
      out.push(',');
      continue;
    }
    let row = '';
    for (let i = 0; i < trimmed.length; ) {
      let j = i + 1;
      while (j < trimmed.length && trimmed[j] === trimmed[i]) j++;
      const n = j - i;
      row += n > 2 ? runPrefix(n) + trimmed[i] : trimmed.slice(i, j);
      i = j;
    }
    out.push(trimmed.length < hex.length ? row + ',' : row);
  }
  return out.join('');
}

export function zplGraphic(bm: Bitmap, x = 0, y = 0): string {
  const { bytesPerRow, bytes } = packRows(bm, true);
  const total = bytes.length;
  return `^FO${x},${y}^GFA,${total},${total},${bytesPerRow},${zplCompressHex(bytes, bytesPerRow)}^FS`;
}

// ---------------------------------------------------------------- etiqueta

function header(cfg: LabelConfig, w: number, h: number): string[] {
  const dpm = cfg.dpi === 300 ? 12 : 8;
  return [
    '^XA',
    '^CI28', // UTF-8
    cfg.raw.media === 'transferencia' ? '^MTT' : '^MTD',
    '^MNY', // sensor de espacio (etiquetas troqueladas)
    cfg.raw.cutter ? '^MMC' : '^MMT', // cortar cada etiqueta / arrancar
    `^PW${w}`,
    `^LL${h}`,
    '^LH0,0',
    '^LS0',
    `^PR${Math.max(1, Math.min(14, Math.round(cfg.raw.speed)))}`,
    `~SD${String(Math.max(0, Math.min(30, Math.round(cfg.raw.darkness)))).padStart(2, '0')}`,
    `^FX Etiqueta ${cfg.widthMm}x${cfg.heightMm} mm, ${cfg.dpi} dpi (${dpm} puntos/mm)`,
  ];
}

const zplText = (s: string) => s.replace(/[\^~]/g, ' ');

export function zplLabel(data: LabelData, cfg: LabelConfig, measure: FontMeasure, copies = 1): string {
  const L = [] as string[];
  const nativeOk = cfg.raw.mode === 'nativo' && (cfg.rotation === 0 || cfg.rotation === 180);
  if (!nativeOk) {
    const bm = renderForPrinter(data, cfg);
    L.push(...header(cfg, bm.w, bm.h), zplGraphic(bm));
  } else {
    const { w, h } = labelDots(cfg);
    const lay = layoutLabel(data, cfg, measure);
    L.push(...header(cfg, w, h));
    if (cfg.rotation === 180) L.push('^POI');
    const ox = lay.ox;
    const oy = lay.oy;
    // Nombre: una línea por campo; ^FB recorta a lo ancho
    lay.name.lines.forEach((line, i) => {
      const top = Math.round(lay.name.y + oy + i * lay.name.lineStep);
      const hgt = Math.round(lay.name.size);
      const wid = Math.round(lay.name.size * lay.name.scaleX * 0.9);
      L.push(`^FO${lay.name.x + ox},${top}^A0N,${hgt},${wid}^FB${Math.round(lay.name.width)},1,0,L^FD${zplText(line)}^FS`);
    });
    // Precio alineado a la derecha dentro de su caja
    const P = lay.price;
    const ph = Math.round(P.size);
    L.push(
      `^FO${Math.round(P.box.x) + ox},${Math.round(P.baseline - P.size * 0.72) + oy}^A0N,${ph},${ph}^FB${Math.round(P.box.w)},1,0,R^FD${zplText(P.text)}^FS`,
    );
    if (P.unit) {
      const uh = Math.round(P.unit.size);
      L.push(`^FO${Math.round(P.box.x) + ox},${Math.round(P.unit.baseline - uh * 0.72) + oy}^A0N,${uh},${uh}^FB${Math.round(P.box.w)},1,0,R^FD${zplText(P.unit.text)}^FS`);
    }
    const B = lay.barcode;
    if (B && data.barcode) {
      const md = moduleDots(cfg);
      const hBar = B.barBottom - B.top;
      const code = data.barcode.code;
      const sym = data.barcode.symbology;
      if (sym === 'upce') {
        // UPC-E: como gráfico (la sintaxis de ^B9 varía entre firmwares)
        const bm = renderForPrinter(data, { ...cfg, rotation: 0 });
        const crop = cropBitmap(bm, B.x0 + ox, B.top + oy, B.width, B.textBaseline - B.top + 2);
        L.push(zplGraphic(crop, B.x0 + ox, B.top + oy));
      } else {
        const cmd = sym === 'ean13' ? '^BE' : sym === 'ean8' ? '^B8' : '^BU';
        const body = code.slice(0, -1); // la impresora calcula el verificador
        L.push(`^BY${md}`, `^FO${B.barsX + ox},${B.top + oy}${cmd}N,${hBar},${B.showText ? 'Y' : 'N'},N^FD${body}^FS`);
      }
    } else if (lay.internal) {
      const s = Math.round(lay.internal.size);
      L.push(`^FO${lay.internal.x + ox},${Math.round(lay.internal.baseline - s * 0.72) + oy}^A0N,${s},${s}^FD${zplText(lay.internal.text)}^FS`);
    }
  }
  L.push(`^PQ${copies},0,1,Y`, '^XZ');
  return L.join('\n');
}

function cropBitmap(bm: Bitmap, x: number, y: number, w: number, h: number): Bitmap {
  const out = { w, h, data: new Uint8Array(w * h) };
  for (let yy = 0; yy < h; yy++)
    for (let xx = 0; xx < w; xx++) {
      const sx = x + xx;
      const sy = y + yy;
      if (sx >= 0 && sy >= 0 && sx < bm.w && sy < bm.h) out.data[yy * w + xx] = bm.data[sy * bm.w + sx];
    }
  return out;
}

/** Agrupa etiquetas consecutivas del mismo producto en un solo formato con ^PQ (copias). */
export function groupConsecutive(labels: LabelJob[]): { job: LabelJob; copies: number }[] {
  const out: { job: LabelJob; copies: number }[] = [];
  for (const j of labels) {
    const last = out[out.length - 1];
    if (last && last.job.productId === j.productId) last.copies++;
    else out.push({ job: j, copies: 1 });
  }
  return out;
}

export class ZplDriver implements PrintDriver {
  id = 'zpl' as const;
  name = 'ZPL (Zebra)';
  description = 'Comandos ZPL (^XA…^XZ) para Zebra y compatibles. Se envían con el ayudante, por puerto serie o se descargan.';

  build(labels: LabelJob[], cfg: LabelConfig): string {
    const m = canvasMeasure();
    return groupConsecutive(labels)
      .map((g) => zplLabel(g.job.data, cfg, m, g.copies))
      .join('\n');
  }

  async render(labels: LabelJob[], cfg: LabelConfig, opts: PrintOptions = {}): Promise<void> {
    const parts: string[] = [];
    const groups = groupConsecutive(labels);
    const m = canvasMeasure();
    for (let i = 0; i < groups.length; i++) {
      parts.push(zplLabel(groups[i].job.data, cfg, m, groups[i].copies));
      if (i % 10 === 0) {
        opts.onProgress?.(i, groups.length);
        await yieldToUi();
      }
    }
    opts.onProgress?.(groups.length, groups.length);
    const bytes = new TextEncoder().encode(parts.join('\n') + '\n');
    opts.onResult?.(await transportFor(cfg).send(bytes, `${opts.fileBase ?? 'etiquetas'}_${timestamp()}.zpl`));
  }
}
