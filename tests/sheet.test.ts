import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, dotsPerMm, labelDots, mergeConfig, moduleDots } from '../src/config';
import { capacity, paginate, sheetWarnings, slotPos } from '../src/lib/sheet';

const cfg = DEFAULT_CONFIG;

describe('Avery 5160', () => {
  it('corrección vertical por defecto 0.45 mm hacia abajo (también en ajustes guardados antiguos)', () => {
    expect(cfg.sheet.offsetYmm).toBe(0.45);
    expect(slotPos(cfg, 1).y).toBeCloseTo(12.7 + 0.45, 6);
    expect(mergeConfig(cfg, { version: 2, sheet: { offsetYmm: 0, offsetXmm: 0.3 } }).sheet).toMatchObject({ offsetYmm: 0.45, offsetXmm: 0.3 });
    expect(mergeConfig(cfg, { version: 3, sheet: { offsetYmm: -0.2 } }).sheet.offsetYmm).toBe(-0.2);
  });

  it('posiciones exactas de la plantilla', () => {
    const c0 = mergeConfig(cfg, { version: 3, sheet: { offsetYmm: 0 } });
    expect(slotPos(c0, 1)).toEqual({ n: 1, x: 4.7625, y: 12.7 });
    const p3 = slotPos(c0, 3);
    expect(p3.x).toBeCloseTo(4.7625 + 2 * 69.85, 6);
    const p30 = slotPos(c0, 30);
    expect(p30.x + cfg.widthMm).toBeCloseTo(215.9 - 4.7625, 6); // margen derecho 3/16"
    expect(p30.y + cfg.heightMm).toBeCloseTo(279.4 - 12.7, 6); // margen inferior 1/2"
    expect(sheetWarnings(cfg)).toEqual([]);
  });

  it('corrección de la impresora mueve todas las etiquetas', () => {
    const c = mergeConfig(cfg, { version: 3, sheet: { offsetXmm: 0.5, offsetYmm: -1 } });
    expect(slotPos(c, 1)).toEqual({ n: 1, x: 5.2625, y: 11.7 });
  });

  it('etiqueta a 600 dpi con barras de puntos enteros', () => {
    expect(dotsPerMm(cfg)).toBe(24);
    expect(moduleDots(cfg)).toBe(7);
    expect(labelDots(cfg)).toEqual({ w: 1600, h: 610 });
  });

  it('reparte en hojas empezando en una posición libre', () => {
    const items = Array.from({ length: 40 }, (_, i) => i + 1);
    const pages = paginate(items, 25, 30);
    expect(pages.length).toBe(3);
    expect(pages[0].slots.slice(0, 24).every((x) => x === null)).toBe(true);
    expect(pages[0].slots[24]).toBe(1);
    expect(pages[1].slots[0]).toBe(7);
    expect(pages[2].slots.filter((x) => x !== null).length).toBe(4);
    expect(capacity(5, 25, 30)).toBe(126);
    expect(capacity(1, 1, 30)).toBe(30);
  });
});

describe('ofertas', () => {
  it('la selección convierte la etiqueta en oferta, con precio anterior sólo si es mayor', async () => {
    const { toLabelData } = await import('../src/lib/labels');
    const p = { name: 'X', price: 33.9, unit: '', code: { kind: 'barcode', symbology: 'ean13', code: '7422110101331' } } as never;
    expect(toLabelData(p).offer).toBeUndefined();
    expect(toLabelData(p, { selected: true, qty: 1, offer: true }).offer).toEqual({});
    expect(toLabelData(p, { selected: true, qty: 1, offer: true, before: 'L 39.90' }).offer).toEqual({ before: 39.9 });
    expect(toLabelData(p, { selected: true, qty: 1, offer: true, before: '20' }).offer).toEqual({});
    expect(toLabelData(p, { selected: true, qty: 1, offer: false, before: '39.90' }).offer).toBeUndefined();
    expect(toLabelData(p, { selected: true, qty: 1, offer: true, expiry: ' 31/12 ' }).offer).toEqual({ expiry: '31/12' });
  });
});

describe('imprimir aunque haya errores', () => {
  it('los productos con error sólo entran si se permite; sin precio queda en blanco', async () => {
    const { expandJobs } = await import('../src/lib/labels');
    const ok = { id: 'a', name: 'A', price: 10, unit: '', hasError: false, code: { kind: 'empty', code: '' } };
    const bad = { id: 'b', name: 'B', price: null, unit: '', hasError: true, code: { kind: 'invalid', code: '7401006713309' } };
    const sel = { a: { selected: true, qty: 1 }, b: { selected: true, qty: 2 } };
    expect(expandJobs([ok, bad] as never, sel).length).toBe(1);
    const jobs = expandJobs([ok, bad] as never, sel, true);
    expect(jobs.length).toBe(3);
    expect(jobs[1].data.noPrice).toBe(true);
    expect(jobs[1].data.barcode).toBeUndefined();
    expect(jobs[1].data.internalCode).toBe('7401006713309');
  });
});
