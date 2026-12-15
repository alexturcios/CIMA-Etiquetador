/**
 * Impresión en hojas de etiquetas (Avery 5160 / Pres-a-ply 30600) con impresora de tinta o láser.
 *  - printSheets: diálogo del navegador, @page Carta sin márgenes, posiciones absolutas en mm.
 *  - pdfSheets:   PDF tamaño Carta con las mismas posiciones (imprimir en "Tamaño real").
 * Cada etiqueta es la misma imagen de 1 bit que se ve en la vista previa, colocada a su tamaño exacto en mm.
 */
import { dotsPerMm, type LabelConfig } from '../config';
import { bitmapToCanvas, bitmapToPngUrl, encodePng1bit } from '../lib/bitmap';
import type { LabelJob } from '../lib/labels';
import { offerPngBlob, offerPngDataUrl } from '../lib/offer';
import { renderLabel } from '../lib/render';
import { paginate, perSheet, slotPos } from '../lib/sheet';
import { printHtmlPages } from './browser';
import { downloadBlob, timestamp, yieldToUi, type PrintOptions } from './types';

export interface SheetOptions extends PrintOptions {
  /** Primera posición libre de la primera hoja (1 … 30). */
  start?: number;
  /** Hoja de prueba: contornos de las etiquetas, números y regla de 100 mm (para papel normal). */
  test?: boolean;
}

interface Img {
  w: number;
  h: number;
  key: string;
}

/** Imágenes de cada producto (una sola vez por producto). */
async function prepare<T>(
  labels: LabelJob[],
  cfg: LabelConfig,
  opts: SheetOptions,
  encode: (job: LabelJob) => Promise<T>,
): Promise<Map<string, Img & { data: T }>> {
  const dpm = dotsPerMm(cfg);
  const out = new Map<string, Img & { data: T }>();
  for (let i = 0; i < labels.length; i++) {
    const job = labels[i];
    if (!out.has(job.productId)) {
      const bm = renderLabel(job.data, cfg).bitmap;
      out.set(job.productId, { w: bm.w / dpm, h: bm.h / dpm, key: `p_${job.productId}`, data: await encode(job) });
    }
    if (i % 10 === 0) {
      opts.onProgress?.(i, labels.length);
      await yieldToUi();
    }
  }
  opts.onProgress?.(labels.length, labels.length);
  return out;
}

const testTitle = (cfg: LabelConfig) =>
  `Hoja de prueba — ${cfg.sheet.name} · ${cfg.widthMm} × ${cfg.heightMm} mm · corrección X ${cfg.sheet.offsetXmm} mm, Y ${cfg.sheet.offsetYmm} mm · ${timestamp()}`;

// ---------------------------------------------------------------- navegador

export async function printSheets(labels: LabelJob[], cfg: LabelConfig, opts: SheetOptions = {}): Promise<number> {
  const s = cfg.sheet;
  const urls: string[] = [];
  const imgs = await prepare(labels, cfg, opts, async (job) => {
    const url = job.data.offer
      ? URL.createObjectURL(await offerPngBlob(job.data, cfg))
      : await bitmapToPngUrl(renderLabel(job.data, cfg).bitmap, cfg.dpi);
    urls.push(url);
    return url;
  });
  const pages = paginate(labels, opts.start ?? 1, perSheet(cfg));
  const html = pages
    .map((page) => {
      let h = '<div class="sh-page">';
      if (opts.test) {
        h += `<div class="sh-t">${testTitle(cfg)}</div>`;
        h += `<div class="sh-r"></div><div class="sh-t sh-rt">← esta línea debe medir exactamente 100 mm</div>`;
      }
      page.slots.forEach((job, i) => {
        const p = slotPos(cfg, i + 1);
        const pos = `left:${p.x.toFixed(3)}mm;top:${p.y.toFixed(3)}mm`;
        if (job) {
          const im = imgs.get(job.productId)!;
          h += `<img src="${im.data}" alt="" style="${pos};width:${im.w.toFixed(4)}mm;height:${im.h.toFixed(4)}mm">`;
        } else if (opts.test) h += `<div class="sh-n" style="${pos}">${p.n}</div>`;
        if (opts.test) h += `<div class="sh-o" style="${pos}"></div>`;
      });
      return h + '</div>';
    })
    .join('');
  const css = `
    @page { size: ${s.paperWMm}mm ${s.paperHMm}mm; margin: 0; }
    @media print {
      .sh-page { position: relative; width: ${s.paperWMm}mm; height: ${s.paperHMm - 0.5}mm; overflow: hidden;
                 break-after: page; page-break-after: always; }
      .sh-page:last-child { break-after: auto; page-break-after: auto; }
      .sh-page > * { position: absolute; }
      .sh-page img { display: block; max-width: none; image-rendering: pixelated; image-rendering: crisp-edges; }
      .sh-o { width: ${cfg.widthMm}mm; height: ${cfg.heightMm}mm; box-sizing: border-box; border: 0.15mm solid #777;
              border-radius: ${s.cornerRadiusMm}mm; }
      .sh-n { width: ${cfg.widthMm}mm; height: ${cfg.heightMm}mm; display: flex; align-items: center; justify-content: center;
              font: 14pt Arial, sans-serif; color: #999; }
      .sh-t { left: ${s.marginLeftMm + 2}mm; top: 3.5mm; font: 7.5pt Arial, sans-serif; white-space: nowrap; }
      .sh-r { left: ${s.marginLeftMm + 2}mm; top: 9mm; width: 100mm; height: 0; border-top: 0.25mm solid #000; }
      .sh-r::before, .sh-r::after { content: ''; position: absolute; top: -1.5mm; height: 3mm; border-left: 0.25mm solid #000; }
      .sh-r::before { left: 0; } .sh-r::after { right: 0; }
      .sh-rt { left: ${s.marginLeftMm + 105}mm; top: 7.3mm; }
    }`;
  await printHtmlPages(html, css, () => urls.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u)));
  return pages.length;
}

// ---------------------------------------------------------------- PDF

export async function pdfSheets(labels: LabelJob[], cfg: LabelConfig, opts: SheetOptions = {}): Promise<number> {
  const { jsPDF } = await import('jspdf');
  const s = cfg.sheet;
  const doc = new jsPDF({ unit: 'mm', format: [s.paperWMm, s.paperHMm], orientation: 'portrait', compress: true });
  doc.setProperties({ title: 'Etiquetas de precio', creator: 'Etiquetas de precio' });
  // PNG de 1 bit (mucho más liviano); si jsPDF no lo acepta, PNG normal desde canvas
  let oneBit = true;
  const imgs = await prepare(labels, cfg, opts, async (job) => {
    if (job.data.offer) {
      const color = await offerPngDataUrl(job.data, cfg);
      return { png1: null, canvas: () => color };
    }
    const bm = renderLabel(job.data, cfg).bitmap;
    return { png1: await encodePng1bit(bm, cfg.dpi) as Uint8Array | null, canvas: () => bitmapToCanvas(bm).toDataURL('image/png') };
  });
  const pages = paginate(labels, opts.start ?? 1, perSheet(cfg));
  pages.forEach((page, pi) => {
    if (pi > 0) doc.addPage([s.paperWMm, s.paperHMm], 'portrait');
    if (opts.test) {
      const x = s.marginLeftMm + 2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(pdfSafe(testTitle(cfg)), x, 6);
      doc.setLineWidth(0.25);
      doc.line(x, 9, x + 100, 9);
      doc.line(x, 7.5, x, 10.5);
      doc.line(x + 100, 7.5, x + 100, 10.5);
      doc.text('<- esta linea debe medir exactamente 100 mm (imprimir en "Tamano real")', x + 103, 9.8);
    }
    page.slots.forEach((job, i) => {
      const p = slotPos(cfg, i + 1);
      if (job) {
        const im = imgs.get(job.productId)!;
        if (oneBit && im.data.png1) {
          try {
            doc.addImage(im.data.png1, 'PNG', p.x, p.y, im.w, im.h, im.key, 'FAST');
          } catch {
            oneBit = false;
          }
        }
        if (!oneBit || !im.data.png1) doc.addImage(im.data.canvas(), 'PNG', p.x, p.y, im.w, im.h, `${im.key}_c`, 'FAST');
      } else if (opts.test) {
        doc.setFontSize(14);
        doc.setTextColor(150);
        doc.text(String(p.n), p.x + cfg.widthMm / 2, p.y + cfg.heightMm / 2 + 2, { align: 'center' });
        doc.setTextColor(0);
      }
      if (opts.test) {
        doc.setDrawColor(120);
        doc.setLineWidth(0.15);
        doc.roundedRect(p.x, p.y, cfg.widthMm, cfg.heightMm, s.cornerRadiusMm, s.cornerRadiusMm);
        doc.setDrawColor(0);
      }
    });
  });
  downloadBlob(doc.output('blob'), `${opts.fileBase ?? 'hojas'}_${timestamp()}.pdf`);
  return pages.length;
}

/** Las fuentes estándar del PDF sólo tienen Latin-1: quitar acentos y símbolos. */
const pdfSafe = (t: string) =>
  t
    .replace(/[—–]/g, '-')
    .replace(/·/g, '|')
    .replace(/×/g, 'x')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
