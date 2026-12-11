import { useEffect, useRef, useState } from 'preact/hooks';
import { dotsPerMm, moduleDots, type LabelConfig } from '../config';
import { bitmapToImageData, rotateBitmap } from '../lib/bitmap';
import type { LabelJob } from '../lib/labels';
import { renderLabel } from '../lib/render';

interface Props {
  labels: LabelJob[];
  cfg: LabelConfig;
  onClose: () => void;
}

/** Muestra los puntos exactos que imprimirá el cabezal (1 bit, dpi configurados). */
export function Simulator({ labels, cfg, onClose }: Props) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(2);
  const [asPrinted, setAsPrinted] = useState(true);
  const [guides, setGuides] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const job = labels[i];
  const dpm = dotsPerMm(cfg);
  const md = moduleDots(cfg);

  const rendered = job ? renderLabel(job.data, cfg) : null;
  const bm = rendered ? (asPrinted ? rotateBitmap(rendered.bitmap, cfg.rotation) : rendered.bitmap) : null;

  useEffect(() => {
    if (!bm || !canvas.current || !rendered) return;
    const c = canvas.current;
    c.width = bm.w;
    c.height = bm.h;
    const ctx = c.getContext('2d')!;
    ctx.putImageData(bitmapToImageData(bm), 0, 0);
    if (guides && (!asPrinted || cfg.rotation === 0)) {
      const L = rendered.layout;
      const m = cfg.marginMm * dpm;
      ctx.strokeStyle = 'rgba(0,120,255,.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(m + 0.5, m + 0.5, L.W - 2 * m - 1, L.H - 2 * m - 1);
      if (L.barcode) {
        const B = L.barcode;
        ctx.fillStyle = 'rgba(255,0,0,.25)';
        ctx.fillRect(B.x0 + L.ox, B.top + L.oy, B.geo.quietLeft * md, B.guardBottom - B.top);
        ctx.fillRect(B.barsX + B.geo.modules * md + L.ox, B.top + L.oy, B.geo.quietRight * md, B.guardBottom - B.top);
      }
      ctx.strokeStyle = 'rgba(0,170,0,.8)';
      const P = L.price.box;
      ctx.strokeRect(P.x + L.ox + 0.5, P.y + L.oy + 0.5, P.w, P.h);
    }
  }, [bm, guides]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((n) => Math.min(labels.length - 1, n + 1));
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [labels.length]);

  if (!job || !bm || !rendered) return null;
  const black = bm.data.reduce((a, b) => a + b, 0);
  const B = rendered.layout.barcode;

  return (
    <div class="modal-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal simulator" role="dialog" aria-label="Simulador de impresión">
        <div class="modal-head">
          <h2>
            Simulador · etiqueta {job.n} ({i + 1} de {labels.length})
          </h2>
          <button class="btn" type="button" onClick={onClose}>
            Cerrar ✕
          </button>
        </div>
        <div class="sim-controls">
          <button class="btn" type="button" disabled={i === 0} onClick={() => setI(i - 1)}>
            ◀ Anterior
          </button>
          <button class="btn" type="button" disabled={i >= labels.length - 1} onClick={() => setI(i + 1)}>
            Siguiente ▶
          </button>
          <label class="field-inline">
            Zoom
            <select value={zoom} onChange={(e) => setZoom(Number((e.target as HTMLSelectElement).value))}>
              {[1, 2, 3, 4, 6, 8].map((z) => (
                <option key={z} value={z}>
                  {z}× (1 punto = {z} px)
                </option>
              ))}
            </select>
          </label>
          <label class="field-inline">
            <input type="checkbox" checked={asPrinted} onChange={(e) => setAsPrinted((e.target as HTMLInputElement).checked)} /> Como sale del cabezal (rotación {cfg.rotation}°)
          </label>
          <label class="field-inline">
            <input type="checkbox" checked={guides} onChange={(e) => setGuides((e.target as HTMLInputElement).checked)} /> Guías (márgenes, zonas de silencio)
          </label>
        </div>
        <div class="sim-stage">
          <canvas ref={canvas} class="sim-canvas" style={{ width: `${bm.w * zoom}px`, height: `${bm.h * zoom}px` }} />
        </div>
        <div class="sim-info">
          <div>
            <b>{job.data.name}</b>
          </div>
          <div>
            {bm.w} × {bm.h} puntos ({(bm.w / dpm).toFixed(2)} × {(bm.h / dpm).toFixed(2)} mm) a {cfg.dpi} dpi · {black.toLocaleString('es-HN')} puntos negros (
            {((black / bm.data.length) * 100).toFixed(1)} %)
          </div>
          {B ? (
            <div>
              {B.geo.symbology.toUpperCase()} {B.geo.text} · módulo {md} puntos = {(md / dpm).toFixed(3)} mm · ancho con zonas de silencio{' '}
              {((B.width / dpm) as number).toFixed(2)} mm · barras {((B.barBottom - B.top) / dpm).toFixed(1)} mm de alto
            </div>
          ) : (
            <div>Sin código de barras</div>
          )}
          {rendered.layout.warnings.map((w) => (
            <div class="alert alert-warn small" key={w}>
              {w}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
