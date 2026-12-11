import { describe, expect, it } from 'vitest';
import { analyzeCode, expandScientific, expandUpcE, gtinCheckDigit, isValidGtin, isValidUpcE } from '../src/lib/gtin';

describe('dígito verificador', () => {
  it('EAN-13', () => {
    expect(gtinCheckDigit('741100032970')).toBe(2);
    expect(isValidGtin('7411000329702')).toBe(true);
    expect(isValidGtin('7411000329703')).toBe(false);
    expect(isValidGtin('8007150902781')).toBe(true);
  });
  it('EAN-8', () => {
    expect(gtinCheckDigit('9638507')).toBe(4);
    expect(isValidGtin('96385074')).toBe(true);
  });
  it('UPC-A', () => {
    expect(isValidGtin('784562403058')).toBe(true);
    expect(isValidGtin('036000291452')).toBe(true);
  });
  it('UPC-E expande a UPC-A', () => {
    // Miller Draft (muestra real): 03456217 → 034100000562 + 7
    expect(expandUpcE('03456217')).toBe('034100005627');
    expect(isValidUpcE('03456217')).toBe(true);
    expect(expandUpcE('01234565')).toBe('012345000065');
    expect(isValidUpcE('01234565')).toBe(true);
  });
});

describe('analyzeCode', () => {
  it('EAN-13 válido', () => {
    const a = analyzeCode('7411000329702');
    expect(a.kind).toBe('barcode');
    expect(a.symbology).toBe('ean13');
    expect(a.issues).toHaveLength(0);
  });
  it('quita espacios y guiones', () => {
    expect(analyzeCode(' 741 1000-329702 ').code).toBe('7411000329702');
    expect(analyzeCode("'7411000329702").code).toBe('7411000329702');
  });
  it('dígito verificador incorrecto = error', () => {
    const a = analyzeCode('7411000329703');
    expect(a.kind).toBe('invalid');
    expect(a.issues[0].level).toBe('error');
    expect(a.issues[0].msg).toContain('2');
  });
  it('UPC-A de 12 dígitos', () => {
    const a = analyzeCode('784562403058');
    expect(a.symbology).toBe('upca');
    expect(a.issues).toHaveLength(0);
  });
  it('recupera el 0 inicial (11 → 12 dígitos UPC-A)', () => {
    const a = analyzeCode('81537200828');
    expect(a.code).toBe('081537200828');
    expect(a.symbology).toBe('upca');
    expect(a.issues[0].level).toBe('warning');
  });
  it('UPC-E de 8 dígitos tiene prioridad sobre EAN-8 si empieza con 0', () => {
    expect(analyzeCode('03456217').symbology).toBe('upce');
  });
  it('EAN-8', () => {
    expect(analyzeCode('96385074').symbology).toBe('ean8');
  });
  it('7 dígitos → recupera 0 inicial', () => {
    const a = analyzeCode('3456217');
    expect(a.code).toBe('03456217');
  });
  it('códigos internos cortos → sin código de barras (advertencia)', () => {
    const a = analyzeCode('21');
    expect(a.kind).toBe('internal');
    expect(a.issues[0].level).toBe('warning');
  });
  it('vacío → advertencia', () => {
    expect(analyzeCode('').kind).toBe('empty');
  });
  it('prefijo 2 con verificador incorrecto: corregir / sinCodigo / error', () => {
    const fix = analyzeCode('2025170000000', 'corregir');
    expect(fix.kind).toBe('barcode');
    expect(fix.code).toBe('2025170000009');
    expect(isValidGtin(fix.code)).toBe(true);
    expect(fix.issues[0].level).toBe('warning');
    expect(analyzeCode('2025170000000', 'sinCodigo').kind).toBe('internal');
    expect(analyzeCode('2025170000000', 'error').kind).toBe('invalid');
  });
  it('prefijo 2 válido pasa sin advertencias', () => {
    const a = analyzeCode('2045061000000');
    expect(a.kind).toBe('barcode');
    expect(a.issues).toHaveLength(0);
  });
  it('notación científica con todos los dígitos se recupera', () => {
    const a = analyzeCode('7.411000329702E+12');
    expect(a.code).toBe('7411000329702');
    expect(a.kind).toBe('barcode');
  });
  it('notación científica con dígitos perdidos = error', () => {
    const a = analyzeCode('7.41E+12');
    expect(a.kind).toBe('invalid');
    expect(a.issues[0].msg).toMatch(/científica/);
  });
  it('GTIN-14 con 0 inicial', () => {
    expect(analyzeCode('07411000329702').code).toBe('7411000329702');
  });
  it('decimal .0 de exportaciones', () => {
    expect(analyzeCode('7411000329702.0').code).toBe('7411000329702');
  });
});

describe('expandScientific', () => {
  it('detecta pérdida', () => {
    expect(expandScientific('7.41E+12')).toEqual({ digits: '7410000000000', lossy: true });
    expect(expandScientific('7.411000329702E+12')).toEqual({ digits: '7411000329702', lossy: false });
    expect(expandScientific('7,411000329702E+12')?.lossy).toBe(false);
  });
});
