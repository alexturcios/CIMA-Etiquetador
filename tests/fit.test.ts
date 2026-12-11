import { describe, expect, it } from 'vitest';
import { fitSingleLine, fitText, wrapText, type Measure } from '../src/lib/fit';

// Fuente monoespaciada ficticia: cada carácter mide 0.6 × tamaño.
const mono: Measure = (t, size) => t.length * size * 0.6;

describe('wrapText', () => {
  it('envuelve por palabras', () => {
    expect(wrapText('AAA BBB CCC', 7 * 0.6 * 10, 10, 1, mono)).toEqual(['AAA BBB', 'CCC']);
  });
  it('parte palabras demasiado largas', () => {
    expect(wrapText('ABCDEFGHIJ', 4 * 0.6 * 10, 10, 1, mono)).toEqual(['ABCD', 'EFGH', 'IJ']);
  });
});

describe('fitText', () => {
  const base = { maxWidth: 60, maxLines: 2, maxSize: 10, minSize: 5, step: 0.5, measure: mono };

  it('texto corto: tamaño máximo, una línea', () => {
    const r = fitText('ARROZ', base);
    expect(r).toMatchObject({ size: 10, scaleX: 1, lines: ['ARROZ'], truncated: false });
  });

  it('texto que necesita 2 líneas', () => {
    const r = fitText('ACEITE DE OLIVA', base);
    expect(r.lines.length).toBe(2);
    expect(r.size).toBe(10);
    expect(r.truncated).toBe(false);
  });

  it('reduce el tamaño si no cabe en 2 líneas', () => {
    const r = fitText('TAJADAS DE PLATANO ZAMBOS CON CHICHARRON 138GR', { ...base, minSize: 4 });
    expect(r.size).toBeLessThan(10);
    expect(r.lines.length).toBeLessThanOrEqual(2);
    expect(r.truncated).toBe(false);
    for (const l of r.lines) expect(mono(l, r.size) * r.scaleX).toBeLessThanOrEqual(60);
  });

  it('usa compresión horizontal antes que achicar', () => {
    const r = fitText('ABCDEFGHIJK', { ...base, maxLines: 1, minScaleX: 0.8 }); // 11 chars × 6 = 66 > 60
    expect(r.size).toBe(10);
    expect(r.scaleX).toBeLessThan(1);
    expect(r.scaleX).toBeGreaterThanOrEqual(0.8);
  });

  it('elipsis como último recurso', () => {
    const long = 'PALABRA '.repeat(30);
    const r = fitText(long, base);
    expect(r.truncated).toBe(true);
    expect(r.size).toBe(5);
    expect(r.lines.length).toBe(2);
    expect(r.lines[1].endsWith('…')).toBe(true);
    for (const l of r.lines) expect(mono(l, r.size)).toBeLessThanOrEqual(60);
  });

  it('texto vacío', () => {
    expect(fitText('  ', base).lines).toEqual([]);
  });
});

describe('fitSingleLine', () => {
  it('no cambia si cabe', () => {
    expect(fitSingleLine('L 8.00', 100, 10, 2, mono)).toBe(10);
  });
  it('achica para que quepa', () => {
    const s = fitSingleLine('L 1,234.50', 40, 10, 2, mono);
    expect(mono('L 1,234.50', s)).toBeLessThanOrEqual(40);
    expect(s).toBeGreaterThan(6);
  });
});
