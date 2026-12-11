/**
 * Hoja de calibración: página Carta o A4 con etiquetas de 80×30 mm a escala 100 %, marcas de corte
 * y una regla de 100 mm para verificar que la impresora no escaló. Sirve para probar tamaño y escaneo
 * con una impresora de oficina antes de tener el rollo.
 */
import { dotsPerMm, type LabelConfig } from '../config';
import { downloadBlob, timestamp } from '../drivers/types';
import { printHtmlPages } from '../drivers/browser';
import { bitmapToCanvas, bitmapToPngUrl } from './bitmap';
import type { LabelJob } from './labels';
import { renderLabel } from './render';

export type Paper = 'carta' | 'a4';
export const PAPER: Record<Paper, { w: number; h: number; name: string }> = {
  carta: { w: 215.9, h: 279.4, name: 'Carta (Letter)' },
  a4: { w: 210, h: 297, name: 'A4' },
};

export interface SheetSlot {
  x: number;
  y: number;
}

export interface SheetLayout {
  paper: { w: number; h: number };
  cols: number;
  rows: number;
  slots: SheetSlot[];
  labelW: number;
  labelH: number;
  ruler: { x: number; y: number; len: number };
  title: { x: number; y: number };
}

export function sheetLayout(paper: Paper, cfg: LabelConfig): SheetLayout {
  const p = PAPER[paper];
  const margin = 10;
  const header = 20;
  const gapX = 10;
  const gapY = 7;
  const lw = cfg.widthMm;
  const lh = cfg.heightMm;
  const cols = Math.max(1, Math.floor((p.w - 2 * margin + gapX) / (lw + gapX)));
  const rows = Math.max(1, Math.floor((p.h - 2 * margin - header + gapY) / (lh + gapY)));
  const gridW = cols * lw + (cols - 1) * gapX;
  const x0 = (p.w - gridW) / 2;
  const y0 = margin + header;
  const slots: SheetSlot[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) slots.push({ x: x0 + c * (lw + gapX), y: y0 + r * (lh + gapY) });
  return {
    paper: p,
    cols,
    rows,
    slots,
    labelW: lw,
    labelH: lh,
    ruler: { x: x0, y: margin + 12, len: 100 },
    title: { x: x0, y: margin + 4 },
  };
}

/** Marcas de corte en las 4 esquinas (fuera de la etiqueta). Devuelve segmentos [x1,y1,x2,y2] en mm. */
export function cutMarks(s: SheetSlot, w: number, h: number, len = 3, off = 1): [number, number, number, number][] {
  const m: [number, number, number, number][] = [];
  for (const [cx, dx] of [
    [s.x, -1],
    [s.x + w, 1],
  ] as const)
    for (const [cy, dy] of [
      [s.y, -1],
      [s.y + h, 1],
    ] as const) {
      m.push([cx + dx * off, cy, cx + dx * (off + len), cy]); // horizontal
      m.push([cx, cy + dy * off, cx, cy + dy * (off + len)]); // vertical
    }
  return m;
}

function title(cfg: LabelConfig): string {
  return `Hoja de calibración — etiquetas ${cfg.widthMm}×${cfg.heightMm} mm a escala 100 % · ${cfg.dpi} dpi · ${timestamp()}`;
}

export async function printCalibrationSheet(jobs: LabelJob[], cfg: LabelConfig, paper: Paper): Promise<void> {
  const L = sheetLayout(paper, cfg);
  const dpm = dotsPerMm(cfg);
  const urls: string[] = [];
  let html = `<div class="cal-page">`;
  html += `<div class="cal-t" style="left:${L.title.x}mm;top:${L.title.y}mm">${title(cfg)}</div>`;
  html += `<div class="cal-r" style="left:${L.ruler.x}mm;top:${L.ruler.y}mm;width:${L.ruler.len}mm"></div>`;
  html += `<div class="cal-t" style="left:${L.ruler.x + L.ruler.len + 3}mm;top:${L.ruler.y - 2}mm">← esta línea debe medir exactamente 100 mm</div>`;
  for (let i = 0; i < L.slots.length; i++) {
    const s = L.slots[i];
    const job = jobs.length ? jobs[i % jobs.length] : null;
    if (job) {
      const bm = renderLabel(job.data, cfg).bitmap;
      const url = await bitmapToPngUrl(bm);
      urls.push(url);
      html += `<img src="${url}" style="left:${s.x}mm;top:${s.y}mm;width:${bm.w / dpm}mm;height:${bm.h / dpm}mm">`;
    }
    html += `<div class="cal-o" style="left:${s.x}mm;top:${s.y}mm;width:${L.labelW}mm;height:${L.labelH}mm"></div>`;
    for (const [x1, y1, x2, y2] of cutMarks(s, L.labelW, L.labelH)) {
      const horiz = y1 === y2;
      html += `<div class="cal-m" style="left:${Math.min(x1, x2)}mm;top:${Math.min(y1, y2)}mm;${horiz ? `width:${Math.abs(x2 - x1)}mm;height:0` : `height:${Math.abs(y2 - y1)}mm;width:0`}"></div>`;
    }
  }
  html += `</div>`;
  const css = `
    @page { size: ${L.paper.w}mm ${L.paper.h}mm; margin: 0; }
    @media print {
      .cal-page { position: relative; width: ${L.paper.w}mm; height: ${L.paper.h - 0.5}mm; overflow: hidden; }
      .cal-page > * { position: absolute; }
      .cal-page img { image-rendering: pixelated; }
      .cal-t { font: 9pt Arial, sans-serif; white-space: nowrap; }
      .cal-r { height: 0; border-top: 0.3mm solid #000; }
      .cal-r::before, .cal-r::after { content: ''; position: absolute; top: -2mm; height: 4mm; border-left: 0.3mm solid #000; }
      .cal-r::before { left: 0; } .cal-r::after { right: 0; }
      .cal-o { border: 0.1mm dashed #999; box-sizing: border-box; }
      .cal-m { border-left: 0.2mm solid #000; border-top: 0.2mm solid #000; }
    }`;
  await printHtmlPages(html, css, () => urls.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u)));
}

export async function calibrationPdf(jobs: LabelJob[], cfg: LabelConfig, paper: Paper): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const L = sheetLayout(paper, cfg);
  const dpm = dotsPerMm(cfg);
  const doc = new jsPDF({ unit: 'mm', format: [L.paper.w, L.paper.h], orientation: 'portrait', compress: true });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(title(cfg), L.title.x, L.title.y + 3);
  doc.setLineWidth(0.3);
  doc.line(L.ruler.x, L.ruler.y, L.ruler.x + L.ruler.len, L.ruler.y);
  doc.line(L.ruler.x, L.ruler.y - 2, L.ruler.x, L.ruler.y + 2);
  doc.line(L.ruler.x + L.ruler.len, L.ruler.y - 2, L.ruler.x + L.ruler.len, L.ruler.y + 2);
  doc.text('<- esta linea debe medir exactamente 100 mm (imprimir en "Tamano real")', L.ruler.x + L.ruler.len + 3, L.ruler.y + 1);
  L.slots.forEach((s, i) => {
    const job = jobs.length ? jobs[i % jobs.length] : null;
    if (job) {
      const bm = renderLabel(job.data, cfg).bitmap;
      doc.addImage(bitmapToCanvas(bm).toDataURL('image/png'), 'PNG', s.x, s.y, bm.w / dpm, bm.h / dpm, `c_${job.productId}`, 'FAST');
    }
    doc.setDrawColor(160);
    doc.setLineWidth(0.1);
    doc.setLineDashPattern([0.8, 0.8], 0);
    doc.rect(s.x, s.y, L.labelW, L.labelH);
    doc.setLineDashPattern([], 0);
    doc.setDrawColor(0);
    doc.setLineWidth(0.2);
    for (const [x1, y1, x2, y2] of cutMarks(s, L.labelW, L.labelH)) doc.line(x1, y1, x2, y2);
  });
  downloadBlob(doc.output('blob'), `calibracion_${paper}_${timestamp()}.pdf`);
}
