/**
 * PdfDriver: PDF con páginas de 80×30 mm (o 30×80 si está rotado), una etiqueta por página.
 * Útil para probar en impresoras normales ("Tamaño real" / 100 %) y para archivo.
 */
import { dotsPerMm, type LabelConfig } from '../config';
import { bitmapToCanvas } from '../lib/bitmap';
import type { LabelJob } from '../lib/labels';
import { renderForPrinter } from '../lib/render';
import { pageSizeMm } from './browser';
import { downloadBlob, timestamp, yieldToUi, type PrintDriver, type PrintOptions } from './types';

export class PdfDriver implements PrintDriver {
  id = 'pdf' as const;
  name = 'PDF';
  description = 'Descarga un PDF con una etiqueta de 80×30 mm por página. Imprímalo al 100 % ("Tamaño real").';

  async render(labels: LabelJob[], cfg: LabelConfig, opts: PrintOptions = {}): Promise<void> {
    const { jsPDF } = await import('jspdf');
    const page = pageSizeMm(cfg);
    const orientation = page.w >= page.h ? 'landscape' : 'portrait';
    const doc = new jsPDF({ unit: 'mm', format: [page.w, page.h], orientation, compress: true });
    doc.setProperties({ title: 'Etiquetas de precio', creator: 'Etiquetas de precio' });
    const dpm = dotsPerMm(cfg);
    const images = new Map<string, { data: string; w: number; h: number }>();
    for (let i = 0; i < labels.length; i++) {
      const job = labels[i];
      let img = images.get(job.productId);
      if (!img) {
        const bm = renderForPrinter(job.data, cfg);
        img = { data: bitmapToCanvas(bm).toDataURL('image/png'), w: bm.w / dpm, h: bm.h / dpm };
        images.set(job.productId, img);
      }
      if (i > 0) doc.addPage([page.w, page.h], orientation);
      // alias = mismo producto → la imagen se guarda una sola vez en el PDF
      doc.addImage(img.data, 'PNG', 0, 0, img.w, img.h, `p_${job.productId}`, 'FAST');
      if (i % 20 === 0) {
        opts.onProgress?.(i, labels.length);
        await yieldToUi();
      }
    }
    opts.onProgress?.(labels.length, labels.length);
    downloadBlob(doc.output('blob'), `${opts.fileBase ?? 'etiquetas'}_${timestamp()}.pdf`);
  }
}
