/**
 * Mapa de bits de 1 bit (lo que imprime el cabezal): conversión desde canvas, rotación,
 * empaquetado por filas (ZPL/TSPL) y codificación PNG de 1 bit.
 */
import type { Rotation } from '../config';

export interface Bitmap {
  w: number;
  h: number;
  /** 1 byte por punto: 1 = negro (punto quemado), 0 = blanco. */
  data: Uint8Array;
}

export function createBitmap(w: number, h: number): Bitmap {
  return { w, h, data: new Uint8Array(w * h) };
}

/** Umbral sobre luminancia: más alto = más puntos negros. */
export function bitmapFromRGBA(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, threshold: number): Bitmap {
  const bm = createBitmap(w, h);
  for (let i = 0, p = 0; i < bm.data.length; i++, p += 4) {
    const a = rgba[p + 3] / 255;
    // componer sobre blanco
    const lum = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) * a + 255 * (1 - a);
    bm.data[i] = lum < threshold ? 1 : 0;
  }
  return bm;
}

export function rotateBitmap(src: Bitmap, rot: Rotation): Bitmap {
  if (rot === 0) return src;
  const { w, h, data } = src;
  if (rot === 180) {
    const out = createBitmap(w, h);
    for (let i = 0, n = w * h; i < n; i++) out.data[n - 1 - i] = data[i];
    return out;
  }
  const out = createBitmap(h, w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = data[y * w + x];
      // 90° horario: (x,y) → (h-1-y, x)
      if (rot === 90) out.data[x * h + (h - 1 - y)] = v;
      else out.data[(w - 1 - x) * h + y] = v; // 270°
    }
  }
  return out;
}

/** Filas empaquetadas, MSB primero. `blackIsOne` = true → bit 1 es negro (ZPL); false → bit 0 es negro (TSPL). */
export function packRows(bm: Bitmap, blackIsOne = true): { bytesPerRow: number; bytes: Uint8Array } {
  const bytesPerRow = Math.ceil(bm.w / 8);
  const bytes = new Uint8Array(bytesPerRow * bm.h);
  if (!blackIsOne) bytes.fill(0xff);
  for (let y = 0; y < bm.h; y++) {
    for (let x = 0; x < bm.w; x++) {
      if (!bm.data[y * bm.w + x]) continue;
      const idx = y * bytesPerRow + (x >> 3);
      const mask = 0x80 >> (x & 7);
      if (blackIsOne) bytes[idx] |= mask;
      else bytes[idx] &= ~mask;
    }
  }
  return { bytesPerRow, bytes };
}

export function bitmapToImageData(bm: Bitmap): ImageData {
  const img = new ImageData(bm.w, bm.h);
  for (let i = 0, p = 0; i < bm.data.length; i++, p += 4) {
    const c = bm.data[i] ? 0 : 255;
    img.data[p] = img.data[p + 1] = img.data[p + 2] = c;
    img.data[p + 3] = 255;
  }
  return img;
}

export function bitmapToCanvas(bm: Bitmap, canvas: HTMLCanvasElement = document.createElement('canvas')): HTMLCanvasElement {
  canvas.width = bm.w;
  canvas.height = bm.h;
  canvas.getContext('2d')!.putImageData(bitmapToImageData(bm), 0, 0);
  return canvas;
}

// ---------------------------------------------------------------- PNG de 1 bit

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(parts: Uint8Array[]): number {
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i++) c = CRC_TABLE[(c ^ p[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  const t = new TextEncoder().encode(type);
  out.set(t, 4);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32([t, data]));
  return out;
}

async function zlibDeflate(data: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * PNG en escala de grises de 1 bit con pHYs = dpi real, para que el visor/navegador conozca el tamaño físico.
 */
export async function encodePng1bit(bm: Bitmap, dpi?: number): Promise<Uint8Array> {
  // En PNG gris de 1 bit: 0 = negro, 1 = blanco → empaquetar con "negro = 0".
  const { bytesPerRow, bytes } = packRows(bm, false);
  const rawRows = new Uint8Array((bytesPerRow + 1) * bm.h);
  for (let y = 0; y < bm.h; y++) {
    rawRows[y * (bytesPerRow + 1)] = 0; // filtro "None"
    rawRows.set(bytes.subarray(y * bytesPerRow, (y + 1) * bytesPerRow), y * (bytesPerRow + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, bm.w);
  dv.setUint32(4, bm.h);
  ihdr[8] = 1; // profundidad de bits
  ihdr[9] = 0; // escala de grises
  const parts: Uint8Array[] = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr)];
  if (dpi) {
    const phys = new Uint8Array(9);
    const ppm = Math.round(dpi / 0.0254);
    new DataView(phys.buffer).setUint32(0, ppm);
    new DataView(phys.buffer).setUint32(4, ppm);
    phys[8] = 1; // metros
    parts.push(chunk('pHYs', phys));
  }
  parts.push(chunk('IDAT', await zlibDeflate(rawRows)), chunk('IEND', new Uint8Array(0)));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** URL (blob:) de un PNG de 1 bit. Recurre a canvas.toDataURL si el navegador no tiene CompressionStream. */
export async function bitmapToPngUrl(bm: Bitmap, dpi?: number): Promise<string> {
  if (typeof CompressionStream !== 'undefined') {
    const png = await encodePng1bit(bm, dpi);
    return URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
  }
  return bitmapToCanvas(bm).toDataURL('image/png');
}
