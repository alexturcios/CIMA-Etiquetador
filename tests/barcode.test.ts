import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { ROLL_CONFIG, type LabelConfig } from '../src/config';
import { barcodeGeometry, totalModules } from '../src/lib/barcode';
import { createBitmap, packRows, rotateBitmap } from '../src/lib/bitmap';
import type { Symbology } from '../src/lib/gtin';
import { layoutLabel, type FontMeasure } from '../src/lib/render';
import { zplCompressHex } from '../src/drivers/zpl';

// Referencia: bwipjs.raw() de la versión CommonJS (la que sí exporta la función de datos crudos)
const { raw } = createRequire(import.meta.url)('bwip-js') as {
  raw: (o: object) => { sbs: number[]; bbs: number[] }[];
};

const CASES: [Symbology, string, number][] = [
  ['ean13', '7411000329702', 95],
  ['ean13', '2025170000009', 95],
  ['upca', '784562403058', 95],
  ['upca', '081537200828', 95],
  ['upce', '03456217', 51],
  ['ean8', '96385074', 67],
];

describe('geometría de código de barras (bwip-js)', () => {
  it.each(CASES)('%s %s coincide con bwipjs.raw', (sym, text, modules) => {
    const g = barcodeGeometry(sym, text);
    expect(g.modules).toBe(modules);
    const ref = raw({ bcid: sym, text, includetext: true })[0];
    let x = 0;
    const bars: { x: number; w: number; guard: boolean }[] = [];
    ref.sbs.forEach((w, i) => {
      if (i % 2 === 0) bars.push({ x, w, guard: ref.bbs[i / 2] < 0 });
      x += w;
    });
    expect(g.bars).toEqual(bars);
  });

  it('EAN-13 a 3 puntos/módulo y 8 puntos/mm mide 42.375 mm con zonas de silencio', () => {
    const g = barcodeGeometry('ean13', '7411000329702');
    expect(totalModules(g)).toBe(113);
    expect((totalModules(g) * 3) / 8).toBe(42.375);
  });
});

describe('mapa de bits', () => {
  it('rotación 90/180/270', () => {
    const bm = createBitmap(3, 2);
    bm.data.set([1, 0, 0, 0, 0, 0]); // punto en (0,0)
    const r90 = rotateBitmap(bm, 90);
    expect([r90.w, r90.h]).toEqual([2, 3]);
    expect(r90.data[0 * 2 + 1]).toBe(1); // (0,0) → (h-1-0, 0) = (1,0)
    const r180 = rotateBitmap(bm, 180);
    expect(r180.data[5]).toBe(1);
    const r270 = rotateBitmap(bm, 270);
    expect(r270.data[2 * 2 + 0]).toBe(1); // (0,0) → (0, w-1)
  });

  it('empaquetado MSB primero', () => {
    const bm = createBitmap(10, 1);
    bm.data[0] = 1;
    bm.data[9] = 1;
    expect(Array.from(packRows(bm, true).bytes)).toEqual([0x80, 0x40]);
    expect(Array.from(packRows(bm, false).bytes)).toEqual([0x7f, 0xbf]);
  });
});

describe('compresión ZPL', () => {
  it('filas vacías, repetidas y corridas', () => {
    const bytes = new Uint8Array([0, 0, 0, 0, 0xff, 0xff, 0xff, 0x00, 0xff, 0xff, 0xff, 0x00, 0x12, 0x00, 0x00, 0x00]);
    // fila1: vacía → ","   fila2: FFFFFF00 → "LF,"  (6×F = L)   fila3: igual → ":"   fila4: 12 → "12,"
    expect(zplCompressHex(bytes, 4)).toBe(',LF,:12,');
  });
});

describe('layout de etiqueta', () => {
  // Medida ficticia: 0.6 × tamaño por carácter (en puntos)
  const measure: FontMeasure = (t, font) => {
    const size = Number(/([\d.]+)px/.exec(font)![1]);
    return t.length * size * 0.6;
  };
  const cfg: LabelConfig = structuredClone(ROLL_CONFIG);

  it('barras en puntos enteros, módulo de 3 puntos, dentro de la etiqueta y sin invadir el nombre', () => {
    const L = layoutLabel(
      { name: 'ACEITE OLITALIA DE OLIVA 1LT', price: 380, unit: '', barcode: { symbology: 'ean13', code: '8007150902781' } },
      cfg,
      measure,
    );
    expect(L.W).toBe(642); // 80.2 mm × 8
    expect(L.H).toBe(280); // 35 mm × 8
    expect(L.md).toBe(3);
    const B = L.barcode!;
    expect(Number.isInteger(B.barsX)).toBe(true);
    expect(Number.isInteger(B.top)).toBe(true);
    expect(B.x0).toBe(16); // 2 mm
    expect(B.barsX).toBe(16 + 11 * 3); // zona de silencio izquierda de 11 módulos
    expect(B.x0 + B.width).toBeLessThanOrEqual(642 - 16);
    expect(L.warnings).toEqual([]);
    expect(L.price.box.x).toBeGreaterThan(B.x0 + B.width);
  });

  it('300 dpi → 962×420 puntos y módulo de 4 puntos', () => {
    const L = layoutLabel(
      { name: 'X', price: 1, unit: '', barcode: { symbology: 'ean13', code: '7411000329702' } },
      { ...cfg, dpi: 300 },
      measure,
    );
    expect([L.W, L.H, L.md]).toEqual([962, 420, 4]);
  });

  it('producto por libra muestra "por lb"', () => {
    const L = layoutLabel({ name: 'POLLO', price: 40.55, unit: 'lb' }, cfg, measure);
    expect(L.price.unit?.text).toBe('por lb');
    expect(L.price.text).toBe('L 40.55');
  });
});
