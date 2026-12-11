/**
 * TsplDriver (TSC, Xprinter, Gprinter, HPRT y muchas chinas compatibles). Archivo .prn.
 *  - bitmap: BITMAP con la etiqueta completa (idéntico al simulador). Recomendado.
 *  - nativo: TEXT con fuente "0" (TrueType interna) + BARCODE nativo.
 *
 * Nota: en TSPL el comando BITMAP usa bit 0 = punto negro (se invierte respecto a ZPL).
 */
import { moduleDots, type LabelConfig } from '../config';
import { packRows } from '../lib/bitmap';
import type { LabelJob } from '../lib/labels';
import { canvasMeasure, layoutLabel, renderForPrinter, type FontMeasure, type LabelData } from '../lib/render';
import { transportFor } from './transport';
import { timestamp, yieldToUi, type PrintDriver, type PrintOptions } from './types';
import { groupConsecutive } from './zpl';

/** Texto → bytes Windows-1252 (CODEPAGE 1252). Caracteres fuera de rango → "?". */
export function cp1252(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[i] = c < 256 ? c : c === 0x2026 ? 0x85 : c === 0x2014 ? 0x97 : 0x3f;
  }
  return out;
}

const q = (s: string) => '"' + s.replace(/"/g, '\\["]') + '"';

export function setup(cfg: LabelConfig): string[] {
  const rot90 = cfg.rotation === 90 || cfg.rotation === 270;
  const w = rot90 ? cfg.heightMm : cfg.widthMm;
  const h = rot90 ? cfg.widthMm : cfg.heightMm;
  return [
    `SIZE ${w} mm,${h} mm`,
    `GAP ${cfg.gapMm} mm,0 mm`,
    'DIRECTION 0,0',
    'REFERENCE 0,0',
    'OFFSET 0 mm',
    cfg.raw.cutter ? 'SET CUTTER 1' : 'SET CUTTER OFF',
    'SET TEAR ON',
    `DENSITY ${Math.max(0, Math.min(15, Math.round(cfg.raw.darkness / 2)))}`,
    `SPEED ${Math.max(1, Math.min(6, Math.round(cfg.raw.speed)))}`,
    'CODEPAGE 1252',
  ];
}

/** Partes de una etiqueta: texto y bloques binarios (BITMAP). */
export function tsplLabel(data: LabelData, cfg: LabelConfig, measure: FontMeasure, copies = 1): (string | Uint8Array)[] {
  const parts: (string | Uint8Array)[] = ['CLS\r\n'];
  const nativeOk = cfg.raw.mode === 'nativo' && (cfg.rotation === 0 || cfg.rotation === 180);
  if (!nativeOk) {
    const bm = renderForPrinter(data, cfg);
    // TSPL: bit 0 = punto negro (tsplInvert lo invierte si la impresora imprime en negativo)
    const { bytesPerRow, bytes } = packRows(bm, cfg.raw.tsplInvert);
    parts.push(`BITMAP 0,0,${bytesPerRow},${bm.h},0,`, bytes, '\r\n');
  } else {
    if (cfg.rotation === 180) parts.push('DIRECTION 1,0\r\n');
    const lay = layoutLabel(data, cfg, measure);
    const ptPerDot = 72 / cfg.dpi;
    const ox = lay.ox;
    const oy = lay.oy;
    lay.name.lines.forEach((line, i) => {
      const pt = Math.max(6, Math.round(lay.name.size * ptPerDot));
      const top = Math.round(lay.name.y + oy + i * lay.name.lineStep);
      parts.push(`TEXT ${lay.name.x + ox},${top},"0",0,${Math.round(pt * lay.name.scaleX)},${pt},${q(line)}\r\n`);
    });
    const P = lay.price;
    const pp = Math.round(P.size * ptPerDot);
    // alineación 3 = derecha (firmware TSPL2); x = borde derecho
    parts.push(`TEXT ${Math.round(P.right) + ox},${Math.round(P.baseline - P.size * 0.72) + oy},"0",0,${pp},${pp},3,${q(P.text)}\r\n`);
    if (P.unit) {
      const up = Math.round(P.unit.size * ptPerDot);
      parts.push(`TEXT ${Math.round(P.right) + ox},${Math.round(P.unit.baseline - P.unit.size * 0.72) + oy},"0",0,${up},${up},3,${q(P.unit.text)}\r\n`);
    }
    const B = lay.barcode;
    if (B && data.barcode) {
      const md = moduleDots(cfg);
      const type = { ean13: 'EAN13', ean8: 'EAN8', upca: 'UPCA', upce: 'UPCE' }[data.barcode.symbology];
      const c = data.barcode.code;
      const body = data.barcode.symbology === 'upce' ? c.slice(1, 7) : c.slice(0, -1);
      parts.push(`BARCODE ${B.barsX + ox},${B.top + oy},"${type}",${B.barBottom - B.top},${B.showText ? 2 : 0},0,${md},${md},"${body}"\r\n`);
    } else if (lay.internal) {
      const ip = Math.round(lay.internal.size * ptPerDot);
      parts.push(`TEXT ${lay.internal.x + ox},${Math.round(lay.internal.baseline - lay.internal.size * 0.72) + oy},"0",0,${ip},${ip},${q(lay.internal.text)}\r\n`);
    }
  }
  parts.push(`PRINT 1,${copies}\r\n`);
  return parts;
}

export function tsplBytes(labels: LabelJob[], cfg: LabelConfig, measure: FontMeasure = canvasMeasure()): Uint8Array {
  const chunks: Uint8Array[] = [cp1252(setup(cfg).join('\r\n') + '\r\n')];
  for (const g of groupConsecutive(labels)) {
    for (const p of tsplLabel(g.job.data, cfg, measure, g.copies)) chunks.push(typeof p === 'string' ? cp1252(p) : p);
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

export class TsplDriver implements PrintDriver {
  id = 'tspl' as const;
  name = 'TSPL (Rongta / TSC / Xprinter)';
  description = 'Comandos TSPL (SIZE … PRINT) para Rongta, TSC, Xprinter y similares. Se envían con el ayudante, por puerto serie o se descargan.';

  async render(labels: LabelJob[], cfg: LabelConfig, opts: PrintOptions = {}): Promise<void> {
    opts.onProgress?.(0, labels.length);
    await yieldToUi();
    const bytes = tsplBytes(labels, cfg);
    opts.onProgress?.(labels.length, labels.length);
    opts.onResult?.(await transportFor(cfg).send(bytes, `${opts.fileBase ?? 'etiquetas'}_${timestamp()}.prn`));
  }
}
