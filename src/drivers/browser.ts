/**
 * BrowserPrintDriver: imprime con el diálogo del navegador → cualquier driver de Windows.
 * Una etiqueta por página, @page del tamaño de la etiqueta sin márgenes, código como PNG de 1 bit a los dpi exactos.
 */
import { isRotated90, type LabelConfig } from '../config';
import { bitmapToPngUrl, type Bitmap } from '../lib/bitmap';
import type { LabelJob } from '../lib/labels';
import { renderForPrinter } from '../lib/render';
import { yieldToUi, type PrintDriver, type PrintOptions } from './types';

/** Tamaño CSS de una imagen para que 1 píxel = 1 punto del driver (dpi que reporta Windows). */
export function cssSizeIn(bm: Bitmap, cfg: LabelConfig): { w: string; h: string } {
  return { w: `${(bm.w / cfg.dpi).toFixed(5)}in`, h: `${(bm.h / cfg.dpi).toFixed(5)}in` };
}

export function pageSizeMm(cfg: LabelConfig): { w: number; h: number } {
  return isRotated90(cfg) ? { w: cfg.heightMm, h: cfg.widthMm } : { w: cfg.widthMm, h: cfg.heightMm };
}

/** Prepara un contenedor imprimible y abre el diálogo de impresión. */
export async function printHtmlPages(pagesHtml: string, pageCss: string, cleanup: () => void): Promise<void> {
  const style = document.createElement('style');
  style.setAttribute('data-print', '1');
  style.textContent = `
    @media screen { .print-root { display: none !important; } }
    @media print {
      html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
      body > *:not(.print-root) { display: none !important; }
      .print-root { display: block !important; }
    }
    ${pageCss}`;
  const root = document.createElement('div');
  root.className = 'print-root';
  root.innerHTML = pagesHtml;
  document.head.appendChild(style);
  document.body.appendChild(root);
  await Promise.all(
    Array.from(root.querySelectorAll('img')).map((img) => img.decode().catch(() => undefined)),
  );
  await yieldToUi();
  try {
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.removeEventListener('afterprint', finish);
        resolve();
      };
      window.addEventListener('afterprint', finish);
      window.print(); // en Chrome/Edge bloquea hasta cerrar el diálogo
      setTimeout(finish, 1500); // por si el navegador no emite afterprint
    });
  } finally {
    // Retrasar la limpieza: algunos navegadores siguen leyendo el DOM tras window.print()
    setTimeout(() => {
      root.remove();
      style.remove();
      cleanup();
    }, 2000);
  }
}

export class BrowserPrintDriver implements PrintDriver {
  id = 'browser' as const;
  name = 'Impresora (navegador)';
  description = 'Abre el diálogo de impresión. Funciona con el driver de Windows configurado al tamaño de la etiqueta.';

  async render(labels: LabelJob[], cfg: LabelConfig, opts: PrintOptions = {}): Promise<void> {
    const page = pageSizeMm(cfg);
    const urls: string[] = [];
    const urlByProduct = new Map<string, { url: string; size: { w: string; h: string } }>();
    const parts: string[] = [];
    for (let i = 0; i < labels.length; i++) {
      const job = labels[i];
      let entry = urlByProduct.get(job.productId);
      if (!entry) {
        const bm = renderForPrinter(job.data, cfg);
        const url = await bitmapToPngUrl(bm, cfg.dpi);
        urls.push(url);
        entry = { url, size: cssSizeIn(bm, cfg) };
        urlByProduct.set(job.productId, entry);
      }
      parts.push(
        `<div class="pl-page"><img src="${entry.url}" alt="" style="width:${entry.size.w};height:${entry.size.h}"></div>`,
      );
      if (i % 20 === 0) {
        opts.onProgress?.(i, labels.length);
        await yieldToUi();
      }
    }
    opts.onProgress?.(labels.length, labels.length);
    const css = `
      @page { size: ${page.w}mm ${page.h}mm; margin: 0; }
      @media print {
        .pl-page { width: ${page.w}mm; height: ${page.h}mm; overflow: hidden; position: relative;
                   break-after: page; page-break-after: always; margin: 0; padding: 0; }
        .pl-page:last-child { break-after: auto; page-break-after: auto; }
        .pl-page img { position: absolute; left: 0; top: 0; display: block; max-width: none;
                       image-rendering: pixelated; image-rendering: crisp-edges; }
      }`;
    await printHtmlPages(parts.join(''), css, () => urls.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u)));
  }
}
