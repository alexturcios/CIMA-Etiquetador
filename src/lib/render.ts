/**
 * Diseño (layout) y dibujo de una etiqueta. Todo se calcula en PUNTOS de la impresora,
 * de modo que el código de barras queda alineado a la rejilla del cabezal: cada módulo = N puntos enteros.
 */
import { dotsPerMm, labelDots, moduleDots, type LabelConfig } from '../config';
import { barcodeGeometry, totalModules, type BarcodeGeometry } from './barcode';
import { bitmapFromRGBA, rotateBitmap, type Bitmap } from './bitmap';
import { fitSingleLine, fitText } from './fit';
import type { Symbology } from './gtin';
import { drawOffer } from './offer';
import { formatAmount, formatPrice } from './price';

export interface LabelData {
  name: string;
  price: number;
  /** "lb" / "kg" / "" */
  unit: string;
  barcode?: { symbology: Symbology; code: string };
  /** Código interno a mostrar como texto cuando no hay código de barras. */
  internalCode?: string;
  /** Sin precio (producto con error impreso de todos modos): se deja el espacio en blanco. */
  noPrice?: boolean;
  /** Si existe, se imprime el diseño de oferta a color. */
  offer?: { before?: number; expiry?: string };
}

/** Mide el ancho de `text` con la fuente CSS `font` (en puntos). */
export type FontMeasure = (text: string, font: string) => number;

/** Proporción de altura de mayúsculas/dígitos respecto al tamaño de letra (Arial ≈ 0.716). */
const CAP = 0.72;
/** Distancia de la línea base desde el tope del renglón para que quepan tildes sobre mayúsculas. */
const ASC = 0.93;

export interface LabelLayout {
  W: number;
  H: number;
  dpm: number;
  md: number;
  ox: number;
  oy: number;
  name: { x: number; y: number; width: number; size: number; scaleX: number; lineStep: number; lines: string[]; truncated: boolean; font: string };
  price: {
    box: { x: number; y: number; w: number; h: number };
    right: number;
    baseline: number;
    size: number;
    style: 'inline' | 'superindice';
    text: string;
    /** sólo estilo superíndice */
    parts?: { currency: string; int: string; dec: string; curSize: number; decSize: number; gap: number };
    font: (size: number) => string;
    unit?: { text: string; size: number; baseline: number; font: string };
    hidden?: boolean;
  };
  barcode?: {
    geo: BarcodeGeometry;
    x0: number;
    barsX: number;
    top: number;
    barBottom: number;
    guardBottom: number;
    width: number;
    textSize: number;
    textBaseline: number;
    showText: boolean;
    font: (size: number) => string;
  };
  internal?: { text: string; x: number; baseline: number; size: number; font: string };
  warnings: string[];
}

const fontCss = (bold: boolean, size: number, family: string) => `${bold ? 'bold ' : ''}${size.toFixed(2)}px ${family}`;

export function layoutLabel(data: LabelData, cfg: LabelConfig, measure: FontMeasure): LabelLayout {
  const dpm = dotsPerMm(cfg);
  const md = moduleDots(cfg);
  const { w: W, h: H } = labelDots(cfg);
  const mm = (v: number) => v * dpm;
  const margin = mm(cfg.marginMm);
  const warnings: string[] = [];
  const fam = cfg.fontFamily;

  // ---- Nombre
  const n = cfg.name;
  const nameX = Math.round(mm(n.xMm));
  const nameY = Math.round(mm(n.yMm));
  const nameW = n.widthMm > 0 ? mm(n.widthMm) : W - nameX - margin;
  const nameFont = (s: number) => fontCss(n.bold, s, fam);
  const fit = fitText(data.name, {
    maxWidth: nameW,
    maxLines: Math.max(1, Math.round(n.maxLines)),
    maxSize: mm(n.maxSizeMm),
    minSize: mm(Math.min(n.minSizeMm, n.maxSizeMm)),
    step: 0.5,
    minScaleX: n.minScaleX,
    measure: (t, s) => measure(t, nameFont(s)),
  });
  if (fit.truncated) warnings.push('El nombre no cabe completo: se cortó con "…".');
  const nameReserveBottom = nameY + mm(n.maxSizeMm) * (ASC + (Math.max(1, n.maxLines) - 1) * n.lineHeight) + mm(0.4);

  // ---- Código de barras
  let barcode: LabelLayout['barcode'];
  let leftLimit = margin; // borde izquierdo libre para el precio
  const bottom = Math.round(mm(cfg.barcode.bottomMm));
  if (data.barcode) {
    const b = cfg.barcode;
    const geo = barcodeGeometry(data.barcode.symbology, data.barcode.code);
    const x0 = Math.round(mm(b.xMm));
    const barsX = x0 + geo.quietLeft * md;
    const width = totalModules(geo) * md;
    const textSize = Math.round(mm(b.textSizeMm));
    const digitTop = bottom - Math.round(textSize * CAP);
    const barBottom = b.showText ? digitTop - Math.round(mm(b.textGapMm)) : bottom;
    const guardBottom = b.showText ? Math.min(bottom, barBottom + Math.round(mm(b.guardExtendMm))) : bottom;
    const top = barBottom - Math.round(mm(b.barHeightMm));
    barcode = {
      geo,
      x0,
      barsX,
      top,
      barBottom,
      guardBottom,
      width,
      textSize,
      textBaseline: bottom,
      showText: b.showText,
      font: (s) => fontCss(false, s, fam),
    };
    leftLimit = x0 + width + mm(cfg.price.gapMm);
    if (top < nameReserveBottom - 1) warnings.push('El código de barras invade la zona del nombre: reduzca la altura de barras.');
    if (x0 + width > W - margin + 0.5) warnings.push('El código de barras (con zonas de silencio) no cabe a lo ancho.');
    if (x0 < margin - 0.5) warnings.push('La zona de silencio izquierda queda dentro del margen.');
  }

  // ---- Código interno (sin barras)
  let internal: LabelLayout['internal'];
  if (!data.barcode && data.internalCode && cfg.internalCode.show) {
    const size = mm(cfg.internalCode.sizeMm);
    const text = cfg.internalCode.prefix + data.internalCode;
    const font = fontCss(false, size, fam);
    internal = { text, x: Math.round(margin), baseline: bottom, size, font };
    leftLimit = Math.max(leftLimit, margin + measure(text, font) + mm(cfg.price.gapMm));
  }

  // ---- Precio
  const p = cfg.price;
  const right = W - margin;
  const boxTop = p.topMm > 0 ? mm(p.topMm) : nameReserveBottom;
  // el bloque de contenido termina en barcode.bottomMm; el corrimiento vertical lo mueve dentro de la etiqueta
  let boxBottom = Math.min(H - margin, bottom);
  let unit: LabelLayout['price']['unit'];
  if (data.unit) {
    const size = mm(p.unitSizeMm);
    const font = fontCss(true, size, fam);
    unit = { text: `por ${data.unit}`, size, baseline: Math.round(boxBottom), font };
    boxBottom -= size * 1.15;
  }
  const box = { x: leftLimit, y: boxTop, w: right - leftLimit, h: boxBottom - boxTop };
  if (box.w < mm(10)) warnings.push('Queda muy poco espacio para el precio.');
  const priceFont = (s: number) => fontCss(p.bold, s, fam);
  const maxByHeight = Math.min(mm(p.maxSizeMm), box.h / CAP);
  const minSize = mm(p.minSizeMm);
  let size: number;
  let parts: LabelLayout['price']['parts'];
  const text = formatPrice(data.price, p.currency);
  if (p.style === 'superindice') {
    const [int, dec] = formatAmount(data.price).split('.');
    const k = { cur: 0.42, dec: 0.5, gap: 0.06 };
    const widthAt = (s: number) =>
      (p.currency ? measure(p.currency, priceFont(s * k.cur)) + s * k.gap : 0) + measure(int, priceFont(s)) + s * k.gap + measure(dec, priceFont(s * k.dec));
    size = maxByHeight;
    const w100 = widthAt(100);
    if (widthAt(size) > box.w) size = Math.max(minSize, (100 * box.w) / w100);
    while (size > minSize && widthAt(size) > box.w) size -= 0.5;
    parts = { currency: p.currency, int, dec, curSize: size * k.cur, decSize: size * k.dec, gap: size * k.gap };
  } else {
    size = fitSingleLine(text, box.w, maxByHeight, minSize, (t, s) => measure(t, priceFont(s)));
  }
  if (size <= minSize + 0.01 && measure(text, priceFont(size)) > box.w) warnings.push('El precio no cabe a lo ancho.');
  const baseline = Math.round(box.y + (box.h + size * CAP) / 2);

  return {
    W,
    H,
    dpm,
    md,
    ox: Math.round(mm(cfg.offsetXmm)),
    oy: Math.round(mm(cfg.offsetYmm)),
    name: {
      x: nameX,
      y: nameY,
      width: nameW,
      size: fit.size,
      scaleX: fit.scaleX,
      lineStep: fit.size * n.lineHeight,
      lines: fit.lines,
      truncated: fit.truncated,
      font: nameFont(fit.size),
    },
    price: { box, right, baseline, size, style: p.style, text, parts, font: priceFont, unit, hidden: !!data.noPrice },
    barcode,
    internal,
    warnings,
  };
}

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawLabel(ctx: Ctx2D, L: LabelLayout): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, L.W, L.H);
  ctx.translate(L.ox, L.oy);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'alphabetic';

  // Nombre
  ctx.font = L.name.font;
  ctx.textAlign = 'left';
  L.name.lines.forEach((line, i) => {
    const by = L.name.y + L.name.size * ASC + i * L.name.lineStep;
    ctx.save();
    ctx.translate(L.name.x, by);
    ctx.scale(L.name.scaleX, 1);
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });

  // Precio
  const P = L.price;
  if (P.hidden) {
    // sin precio: espacio en blanco para escribirlo a mano
  } else if (P.style === 'superindice' && P.parts) {
    const { currency, int, dec, curSize, decSize, gap } = P.parts;
    const capTop = P.baseline - P.size * CAP;
    ctx.textAlign = 'right';
    ctx.font = P.font(decSize);
    ctx.fillText(dec, P.right, capTop + decSize * CAP);
    let x = P.right - ctx.measureText(dec).width - gap;
    ctx.font = P.font(P.size);
    ctx.fillText(int, x, P.baseline);
    x -= ctx.measureText(int).width + gap;
    if (currency) {
      ctx.font = P.font(curSize);
      ctx.fillText(currency, x, capTop + curSize * CAP);
    }
  } else {
    ctx.textAlign = 'right';
    ctx.font = P.font(P.size);
    ctx.fillText(P.text, P.right, P.baseline);
  }
  if (P.unit) {
    ctx.textAlign = 'right';
    ctx.font = P.unit.font;
    ctx.fillText(P.unit.text, P.right, P.unit.baseline);
  }

  // Código de barras: rectángulos en coordenadas ENTERAS (sin antialias).
  const B = L.barcode;
  if (B) {
    for (const bar of B.geo.bars) {
      const x = B.barsX + bar.x * L.md;
      const bottom = bar.guard ? B.guardBottom : B.barBottom;
      ctx.fillRect(x, B.top, bar.w * L.md, bottom - B.top);
    }
    if (B.showText) {
      ctx.textAlign = 'center';
      for (const h of B.geo.human) {
        const s = h.small ? B.textSize * 0.8 : B.textSize;
        ctx.font = B.font(s);
        ctx.fillText(h.ch, B.barsX + h.center * L.md, B.textBaseline);
      }
    }
  }

  if (L.internal) {
    ctx.textAlign = 'left';
    ctx.font = L.internal.font;
    ctx.fillText(L.internal.text, L.internal.x, L.internal.baseline);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- helpers del navegador

let measureCtx: Ctx2D | null = null;
export function canvasMeasure(): FontMeasure {
  if (!measureCtx) {
    measureCtx =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(8, 8).getContext('2d')!
        : document.createElement('canvas').getContext('2d')!;
  }
  const ctx = measureCtx;
  const cache = new Map<string, number>();
  return (text, font) => {
    const k = font + '\u0000' + text;
    let w = cache.get(k);
    if (w === undefined) {
      ctx.font = font;
      w = ctx.measureText(text).width;
      if (cache.size > 20000) cache.clear();
      cache.set(k, w);
    }
    return w;
  };
}

function makeCanvas(w: number, h: number): { ctx: Ctx2D } {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h);
    return { ctx: c.getContext('2d', { willReadFrequently: true })! };
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { ctx: c.getContext('2d', { willReadFrequently: true })! };
}

export interface RenderedLabel {
  layout: LabelLayout;
  /** Mapa de bits SIN rotar (como se ve en el estante). */
  bitmap: Bitmap;
}

const renderCache = new Map<string, RenderedLabel>();

/** Dibuja la etiqueta en puntos y la convierte a 1 bit (sin rotar). Con caché. */
export function renderLabel(data: LabelData, cfg: LabelConfig): RenderedLabel {
  const key = JSON.stringify([data, cfg]);
  const hit = renderCache.get(key);
  if (hit) {
    renderCache.delete(key);
    renderCache.set(key, hit);
    return hit;
  }
  let layout = layoutLabel(data, cfg, canvasMeasure());
  const { ctx } = makeCanvas(layout.W, layout.H);
  if (data.offer) {
    // oferta en 1 bit (térmica): mismo diseño en blanco y negro
    layout = { ...layout, warnings: drawOffer(ctx, data, cfg, true) };
  } else drawLabel(ctx, layout);
  const img = ctx.getImageData(0, 0, layout.W, layout.H);
  const bitmap = bitmapFromRGBA(img.data, layout.W, layout.H, cfg.threshold);
  const r = { layout, bitmap };
  renderCache.set(key, r);
  if (renderCache.size > 400) renderCache.delete(renderCache.keys().next().value!);
  return r;
}

/** Mapa de bits tal como lo recibe el cabezal (rotado según la configuración). */
export function renderForPrinter(data: LabelData, cfg: LabelConfig): Bitmap {
  return rotateBitmap(renderLabel(data, cfg).bitmap, cfg.rotation);
}
