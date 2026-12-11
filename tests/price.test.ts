import { describe, expect, it } from 'vitest';
import { formatPrice, parsePrice } from '../src/lib/price';

describe('formatPrice', () => {
  it('formato hondureño', () => {
    expect(formatPrice(45.9)).toBe('L 45.90');
    expect(formatPrice(1234.5)).toBe('L 1,234.50');
    expect(formatPrice(8)).toBe('L 8.00');
    expect(formatPrice(1000000.456)).toBe('L 1,000,000.46');
    expect(formatPrice(1.005)).toBe('L 1.01');
    expect(formatPrice(0.1 + 0.2)).toBe('L 0.30');
  });
});

describe('parsePrice', () => {
  const v = (x: unknown) => parsePrice(x).value;
  it('números', () => {
    expect(v(45.9)).toBe(45.9);
    expect(v(21.5504)).toBe(21.55);
  });
  it('texto con punto o coma decimal', () => {
    expect(v('45.90')).toBe(45.9);
    expect(v('45,90')).toBe(45.9);
    expect(v('45,5')).toBe(45.5);
    expect(v('0,75')).toBe(0.75);
  });
  it('miles', () => {
    expect(v('1,234.50')).toBe(1234.5);
    expect(v('1.234,50')).toBe(1234.5);
    expect(v('1,234')).toBe(1234);
    expect(v('1.234.567')).toBe(1234567);
  });
  it('con moneda', () => {
    expect(v('L 45.90')).toBe(45.9);
    expect(v('L.45.90')).toBe(45.9);
    expect(v('L. 1,234.50')).toBe(1234.5);
    expect(v('Lps 33.90')).toBe(33.9);
    expect(v('HNL 10')).toBe(10);
  });
  it('errores', () => {
    expect(parsePrice('').error).toBeTruthy();
    expect(parsePrice(null).error).toBeTruthy();
    expect(parsePrice('abc').error).toBeTruthy();
    expect(parsePrice(0).error).toMatch(/cero/);
    expect(parsePrice(-5).error).toMatch(/negativo/);
    expect(parsePrice('12.5.3').error).toBeTruthy();
  });
});
