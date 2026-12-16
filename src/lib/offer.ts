/**
 * Etiqueta de OFERTA a color (tiempo limitado), con la paleta de Cima Fresh Market.
 *
 * Criterios del manual de marca: fondo blanco dominante, verde para marca, amarillo sol para el precio
 * (carbón sobre amarillo), lima sólo como detalle, curva suave inspirada en el arco del logo,
 * bloques con esquinas ligeramente redondeadas. Poca superficie con tinta (≈ 20 % de la etiqueta).
 * El logo NO se coloca: la etiqueta es más pequeña que su tamaño mínimo (60 mm).
 */
import { dotsPerMm, labelDots, moduleDots, type LabelConfig } from '../config';
import { barcodeGeometry, totalModules } from './barcode';
import { fitSingleLine, fitText } from './fit';
import { formatPrice } from './price';
import type { LabelData } from './render';

export const BRAND = {
  green: '#14632C',
  greenLive: '#168239',
  lime: '#A7C92A',
  yellow: '#FFC51B',
  charcoal: '#243328',
  gray: '#5B6B5F',
};

const CAP = 0.72;
const ASC = 0.93;
const HEAVY = '"Arial Black", "Arial Bold", Arial, sans-serif';

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

export interface OfferRender {
  canvas: AnyCanvas;
  warnings: string[];
}

function makeCanvas(w: number, h: number): { canvas: AnyCanvas; ctx: Ctx2D } {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(w, h);
    return { canvas, ctx: canvas.getContext('2d')! };
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d')! };
}

/** Estrella de 4 puntas (destello). */
function sparkle(ctx: Ctx2D, cx: number, cy: number, r: number) {
  const k = r * 0.28;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + k, cy - k, cx + r, cy);
  ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + r);
  ctx.quadraticCurveTo(cx - k, cy + k, cx - r, cy);
  ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - r);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawOffer(ctx: Ctx2D, data: LabelData, cfg: LabelConfig): string[] {
  const dpm = dotsPerMm(cfg);
  const md = moduleDots(cfg);
  const { w: W, h: H } = labelDots(cfg);
  const mm = (v: number) => v * dpm;
  const M = mm(cfg.marginMm);
  const fam = cfg.fontFamily;
  const o = cfg.offer;
  const warnings: string[] = [];
  const measure = (t: string, font: string) => {
    ctx.font = font;
    return ctx.measureText(t).width;
  };

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(Math.round(mm(cfg.offsetXmm)), Math.round(mm(cfg.offsetYmm)));
  ctx.textBaseline = 'alphabetic';

  // ---- Etiqueta "★ OFERTA" (verde, esquinas redondeadas)
  const tagH = mm(4.4);
  const tagSize = mm(2.75);
  const tagFont = `900 ${tagSize}px ${HEAVY}`;
  const head = (o.headline || 'OFERTA').toUpperCase();
  const starR = mm(1.15);
  const padL = mm(1.0);
  const padR = mm(1.3);
  const tagW = padL + starR * 2 + mm(0.8) + measure(head, tagFont) + padR;
  const tagX = M;
  const tagY = M;
  ctx.fillStyle = BRAND.green;
  roundRect(ctx, tagX, tagY, tagW, tagH, mm(1.1));
  ctx.fill();
  ctx.fillStyle = BRAND.yellow;
  sparkle(ctx, tagX + padL + starR, tagY + tagH / 2, starR);
  ctx.fillStyle = '#fff';
  ctx.font = tagFont;
  ctx.textAlign = 'left';
  ctx.fillText(head, tagX + padL + starR * 2 + mm(0.8), tagY + tagH / 2 + (tagSize * CAP) / 2);

  // ---- Nombre (a la derecha de la etiqueta verde, hasta 2 líneas)
  const nameX = tagX + tagW + mm(1.4);
  const nameW = W - M - nameX;
  const nameFont = (s: number) => `bold ${s.toFixed(2)}px ${fam}`;
  const fit = fitText(data.name, {
    maxWidth: nameW,
    maxLines: 2,
    maxSize: mm(3.0),
    minSize: mm(2.0),
    step: 0.5,
    minScaleX: 0.75,
    measure: (t, s) => measure(t, nameFont(s)),
  });
  if (fit.truncated) warnings.push('El nombre no cabe completo: se cortó con "…".');
  ctx.fillStyle = BRAND.charcoal;
  ctx.font = nameFont(fit.size);
  const lineStep = fit.size * 1.05;
  // una sola línea → centrarla verticalmente con la etiqueta verde
  const nameTop = fit.lines.length === 1 ? tagY + tagH / 2 - (fit.size * CAP) / 2 - fit.size * (ASC - CAP) : M - mm(0.1);
  fit.lines.forEach((line, i) => {
    ctx.save();
    ctx.translate(nameX, nameTop + fit.size * ASC + i * lineStep);
    ctx.scale(fit.scaleX, 1);
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });

  // ---- Curva de marca (lima + verde), como el arco bajo las montañas
  const arcY0 = mm(10.2);
  const arcPeak = mm(8.3);
  const arcY1 = mm(9.4);
  const arcEnd = W - M - mm(6.5); // deja espacio a los rayos del sol del precio
  ctx.lineCap = 'round';
  ctx.strokeStyle = BRAND.lime;
  ctx.lineWidth = mm(0.55);
  ctx.beginPath();
  ctx.moveTo(M, arcY0);
  ctx.quadraticCurveTo(arcEnd * 0.52, arcPeak, arcEnd, arcY1);
  ctx.stroke();
  ctx.strokeStyle = BRAND.greenLive;
  ctx.lineWidth = mm(0.28);
  ctx.beginPath();
  ctx.moveTo(M + mm(6), arcY0 + mm(0.75));
  ctx.quadraticCurveTo(arcEnd * 0.55, arcPeak + mm(0.9), arcEnd - mm(1.5), arcY1 + mm(0.95));
  ctx.stroke();

  // ---- Código de barras (negro, puntos enteros)
  const bottom = Math.round(mm(cfg.barcode.bottomMm));
  let leftLimit = M;
  if (data.barcode) {
    const geo = barcodeGeometry(data.barcode.symbology, data.barcode.code);
    const x0 = Math.round(mm(cfg.barcode.xMm));
    const barsX = x0 + geo.quietLeft * md;
    const width = totalModules(geo) * md;
    const textSize = Math.round(mm(cfg.barcode.textSizeMm));
    const barBottom = bottom - Math.round(textSize * CAP) - Math.round(mm(cfg.barcode.textGapMm));
    const guardBottom = Math.min(bottom, barBottom + Math.round(mm(cfg.barcode.guardExtendMm)));
    const top = Math.round(Math.max(mm(11.6), barBottom - mm(o.barHeightMm)));
    ctx.fillStyle = '#000';
    for (const bar of geo.bars) ctx.fillRect(barsX + bar.x * md, top, bar.w * md, (bar.guard ? guardBottom : barBottom) - top);
    ctx.textAlign = 'center';
    for (const h of geo.human) {
      ctx.font = `${(h.small ? textSize * 0.8 : textSize).toFixed(2)}px ${fam}`;
      ctx.fillText(h.ch, barsX + h.center * md, bottom);
    }
    leftLimit = x0 + width + mm(1.2);
  } else if (data.internalCode && cfg.internalCode.show) {
    const s = mm(cfg.internalCode.sizeMm);
    const t = cfg.internalCode.prefix + data.internalCode;
    ctx.font = `${s}px ${fam}`;
    ctx.fillStyle = BRAND.charcoal;
    ctx.textAlign = 'left';
    ctx.fillText(t, M, bottom);
    leftLimit = Math.max(leftLimit, M + measure(t, ctx.font) + mm(1.2));
  }

  // ---- Bloque del precio
  const right = W - M;
  const before = data.offer?.before;
  const expiry = (data.offer?.expiry ?? o.expiry).trim();
  const footer = [data.unit ? `por ${data.unit}` : '', expiry ? `Oferta Exp. el ${expiry}` : ''].filter(Boolean).join(' · ');
  const footSize = mm(1.75);
  const beforeSize = mm(2.0);
  const boxTop = before ? mm(13.0) : mm(11.2);
  const boxBottom = footer ? bottom - footSize * CAP - mm(0.9) : bottom + mm(0.2);
  const boxX = leftLimit;
  const boxW = right - boxX;
  const boxH = boxBottom - boxTop;
  if (boxW < mm(14)) warnings.push('Queda muy poco espacio para el precio.');

  // rayos de sol en la esquina superior derecha
  ctx.strokeStyle = BRAND.yellow;
  ctx.lineWidth = mm(0.5);
  const rc = { x: right - mm(2.2), y: boxTop + mm(2.2) };
  for (const deg of [-125, -95, -65]) {
    const a = (deg * Math.PI) / 180;
    const r0 = mm(3.0);
    const r1 = mm(4.2);
    ctx.beginPath();
    ctx.moveTo(rc.x + Math.cos(a) * r0, rc.y + Math.sin(a) * r0);
    ctx.lineTo(rc.x + Math.cos(a) * r1, rc.y + Math.sin(a) * r1);
    ctx.stroke();
  }

  ctx.fillStyle = BRAND.yellow;
  roundRect(ctx, boxX, boxTop, boxW, boxH, mm(2));
  ctx.fill();

  // pequeño destello lima en la esquina inferior izquierda del bloque
  ctx.fillStyle = BRAND.lime;
  sparkle(ctx, boxX + mm(0.3), boxBottom - mm(0.5), mm(1.05));

  const priceText = formatPrice(data.price, cfg.price.currency);
  const priceFont = (s: number) => `900 ${s.toFixed(2)}px ${HEAVY}`;
  const pad = mm(1.3);
  const maxByH = (boxH - mm(1.8)) / CAP;
  const size = fitSingleLine(priceText, boxW - 2 * pad, Math.min(maxByH, mm(9)), mm(2.5), (t, s) => measure(t, priceFont(s)));
  if (measure(priceText, priceFont(size)) > boxW - 2 * pad + 0.5) warnings.push('El precio no cabe a lo ancho.');
  ctx.fillStyle = BRAND.charcoal;
  ctx.font = priceFont(size);
  ctx.textAlign = 'center';
  if (!data.noPrice) ctx.fillText(priceText, boxX + boxW / 2, boxTop + boxH / 2 + (size * CAP) / 2);

  // "Antes L 00.00" tachado
  if (before) {
    const t = `Antes ${formatPrice(before, cfg.price.currency)}`;
    const f = `bold ${beforeSize.toFixed(2)}px ${fam}`;
    const tw = measure(t, f);
    const by = boxTop - mm(0.9);
    ctx.font = f;
    ctx.textAlign = 'left';
    ctx.fillStyle = BRAND.gray;
    ctx.fillText(t, boxX + mm(0.4), by);
    const strikeX = boxX + mm(0.4) + measure('Antes ', f);
    ctx.strokeStyle = BRAND.gray;
    ctx.lineWidth = mm(0.25);
    ctx.beginPath();
    ctx.moveTo(strikeX - mm(0.2), by - (beforeSize * CAP) / 2);
    ctx.lineTo(boxX + mm(0.4) + tw + mm(0.2), by - (beforeSize * CAP) / 2);
    ctx.stroke();
  }

  // pie: unidad y vigencia
  if (footer) {
    const f = `bold ${footSize.toFixed(2)}px ${fam}`;
    let fs = footSize;
    while (fs > mm(1.3) && measure(footer, `bold ${fs.toFixed(2)}px ${fam}`) > boxW) fs -= mm(0.05);
    ctx.font = fs === footSize ? f : `bold ${fs.toFixed(2)}px ${fam}`;
    ctx.fillStyle = BRAND.greenLive;
    ctx.textAlign = 'right';
    ctx.fillText(footer, right, bottom);
  }

  ctx.restore();
  return warnings;
}

const cache = new Map<string, OfferRender>();

/** Etiqueta de oferta a color, en puntos (24/mm a 600 dpi). Con caché. */
export function renderOffer(data: LabelData, cfg: LabelConfig): OfferRender {
  const key = JSON.stringify([data, cfg]);
  const hit = cache.get(key);
  if (hit) return hit;
  const { w, h } = labelDots(cfg);
  const { canvas, ctx } = makeCanvas(w, h);
  const warnings = drawOffer(ctx, data, cfg);
  const r = { canvas, warnings };
  cache.set(key, r);
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return r;
}

export async function offerPngBlob(data: LabelData, cfg: LabelConfig): Promise<Blob> {
  const { canvas } = renderOffer(data, cfg);
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((res, rej) => (canvas as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error('PNG'))), 'image/png'));
}

export async function offerPngDataUrl(data: LabelData, cfg: LabelConfig): Promise<string> {
  const b = await offerPngBlob(data, cfg);
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.readAsDataURL(b);
  });
}
