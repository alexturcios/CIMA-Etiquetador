import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, dotsPerMm, labelDots, mergeConfig, moduleDots } from '../src/config';
import { capacity, paginate, sheetWarnings, slotPos } from '../src/lib/sheet';

const cfg = DEFAULT_CONFIG;

describe('Avery 5160', () => {
  it('posiciones exactas de la plantilla', () => {
    expect(slotPos(cfg, 1)).toEqual({ n: 1, x: 4.7625, y: 12.7 });
    const p3 = slotPos(cfg, 3);
    expect(p3.x).toBeCloseTo(4.7625 + 2 * 69.85, 6);
    const p30 = slotPos(cfg, 30);
    expect(p30.x + cfg.widthMm).toBeCloseTo(215.9 - 4.7625, 6); // margen derecho 3/16"
    expect(p30.y + cfg.heightMm).toBeCloseTo(279.4 - 12.7, 6); // margen inferior 1/2"
    expect(sheetWarnings(cfg)).toEqual([]);
  });

  it('corrección de la impresora mueve todas las etiquetas', () => {
    const c = mergeConfig(cfg, { sheet: { offsetXmm: 0.5, offsetYmm: -1 } });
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
