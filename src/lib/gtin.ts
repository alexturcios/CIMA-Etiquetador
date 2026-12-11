/**
 * Códigos GTIN: EAN-13, EAN-8, UPC-A, UPC-E.
 * Limpieza de celdas, recuperación de ceros iniciales y validación de dígito verificador.
 */
import type { Prefix2Mode } from '../config';

export type Symbology = 'ean13' | 'ean8' | 'upca' | 'upce';

export interface Issue {
  level: 'error' | 'warning';
  field: 'name' | 'price' | 'code' | 'qty';
  msg: string;
}

export interface CodeAnalysis {
  /** Texto tal como se leyó (ya limpio de espacios). */
  input: string;
  /** Código final que se imprimirá / mostrará. */
  code: string;
  kind: 'barcode' | 'internal' | 'empty' | 'invalid';
  symbology?: Symbology;
  issues: Issue[];
}

/** Dígito verificador GS1 (módulo 10) para el cuerpo dado (sin el dígito verificador). */
export function gtinCheckDigit(body: string): number {
  let sum = 0;
  // Desde la derecha: peso 3, 1, 3, 1...
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) {
    sum += (body.charCodeAt(i) - 48) * w;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidGtin(code: string): boolean {
  if (!/^\d{8,14}$/.test(code)) return false;
  return gtinCheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/** Expande un UPC-E de 8 dígitos (sistema + 6 + verificador) a UPC-A de 12. Devuelve null si no aplica. */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const ns = code[0];
  const d = code.slice(1, 7);
  const check = code[7];
  const last = d[5];
  let body: string;
  if (last === '0' || last === '1' || last === '2') {
    body = d.slice(0, 2) + last + '0000' + d.slice(2, 5);
  } else if (last === '3') {
    body = d.slice(0, 3) + '00000' + d.slice(3, 5);
  } else if (last === '4') {
    body = d.slice(0, 4) + '00000' + d[4];
  } else {
    body = d.slice(0, 5) + '0000' + last;
  }
  return ns + body + check;
}

export function isValidUpcE(code: string): boolean {
  const a = expandUpcE(code);
  return a !== null && isValidGtin(a);
}

/** Limpia el texto de una celda de código: espacios, guiones, apóstrofo inicial, NBSP. */
export function cleanCodeText(s: string): string {
  return String(s).trim().replace(/^'/, '').replace(/[\s   \-_]/g, '');
}

/**
 * Convierte texto en notación científica ("7.411000329702E+12") a dígitos.
 * Si la mantisa no tiene suficientes dígitos (p.ej. "7.41E+12") se marcan como perdidos.
 */
export function expandScientific(s: string): { digits: string; lossy: boolean } | null {
  const m = /^(\d+)(?:[.,](\d*))?[eE]\+?(\d+)$/.exec(s.trim());
  if (!m) return null;
  const intPart = m[1];
  const frac = m[2] ?? '';
  const exp = Number(m[3]);
  const mantissa = (intPart + frac).replace(/^0+(?=\d)/, '');
  const totalLen = intPart.replace(/^0+(?=\d)/, '').length + exp;
  if (frac.length > exp) return { digits: '', lossy: true }; // tendría decimales
  const digits = mantissa.padEnd(totalLen, '0');
  return { digits, lossy: frac.length < exp };
}

const pad = (s: string, n: number) => s.padStart(n, '0');

/**
 * Analiza un código ya limpio y decide simbología, recuperando ceros iniciales cuando aplica.
 */
export function analyzeCode(rawInput: string, prefix2: Prefix2Mode = 'corregir'): CodeAnalysis {
  const input = cleanCodeText(rawInput ?? '');
  const issues: Issue[] = [];
  const res = (r: Omit<CodeAnalysis, 'input' | 'issues'>): CodeAnalysis => ({ input, issues, ...r });
  const warn = (msg: string) => issues.push({ level: 'warning', field: 'code', msg });
  const err = (msg: string) => issues.push({ level: 'error', field: 'code', msg });

  if (!input) {
    warn('Sin código: la etiqueta se imprimirá sin código de barras.');
    return res({ code: '', kind: 'empty' });
  }

  let digits = input;
  if (/[eE]\+?\d+$/.test(input)) {
    const sci = expandScientific(input);
    if (!sci || sci.lossy) {
      err(`Código en notación científica (${input}): Excel perdió dígitos. Formatee la columna como Texto y vuelva a exportar.`);
      return res({ code: input, kind: 'invalid' });
    }
    digits = sci.digits;
    warn(`Código venía en notación científica (${input}); se recuperó como ${digits}.`);
  } else if (/^\d+[.,]0+$/.test(input)) {
    digits = input.replace(/[.,]0+$/, '');
  }

  if (!/^\d+$/.test(digits)) {
    warn(`Código no numérico ("${input}"): se imprimirá sin código de barras.`);
    return res({ code: input, kind: 'internal' });
  }

  const len = digits.length;

  if (len <= 6) {
    warn(`Código interno de ${len} dígito${len === 1 ? '' : 's'}: se imprimirá sin código de barras.`);
    return res({ code: digits, kind: 'internal' });
  }

  if (len === 14) {
    if (digits[0] === '0') {
      const inner = analyzeCode(digits.slice(1), prefix2);
      return { ...inner, input, issues: [...inner.issues] };
    }
    err('GTIN-14 (cajas/bultos) no se usa en etiquetas de góndola.');
    return res({ code: digits, kind: 'invalid' });
  }
  if (len > 14) {
    err(`Código demasiado largo (${len} dígitos).`);
    return res({ code: digits, kind: 'invalid' });
  }

  // 7 dígitos: probablemente EAN-8/UPC-E al que Excel le quitó el 0 inicial.
  if (len === 7) {
    const p = pad(digits, 8);
    if (isValidUpcE(p)) {
      warn(`Se recuperó el 0 inicial: ${p} (UPC-E).`);
      return res({ code: p, kind: 'barcode', symbology: 'upce' });
    }
    if (isValidGtin(p)) {
      warn(`Se recuperó el 0 inicial: ${p} (EAN-8).`);
      return res({ code: p, kind: 'barcode', symbology: 'ean8' });
    }
    warn('Código interno de 7 dígitos: se imprimirá sin código de barras.');
    return res({ code: digits, kind: 'internal' });
  }

  if (len === 8) {
    // UPC-E (empieza con 0/1) tiene prioridad: los EAN-8 reales en la región empiezan con 74x.
    if ((digits[0] === '0' || digits[0] === '1') && isValidUpcE(digits)) {
      return res({ code: digits, kind: 'barcode', symbology: 'upce' });
    }
    if (isValidGtin(digits)) return res({ code: digits, kind: 'barcode', symbology: 'ean8' });
    if (digits[0] === '2') return inStore(digits, 'ean8');
    return badCheck(digits);
  }

  if (len >= 9 && len <= 12) {
    const p = pad(digits, 12);
    if (isValidGtin(p)) {
      if (len < 12) warn(`Se recuperaron ${12 - len} cero(s) inicial(es): ${p} (UPC-A). Verifique que el POS lo reconozca.`);
      return res({ code: p, kind: 'barcode', symbology: 'upca' });
    }
    if (len === 12 && digits[0] === '2') return inStore(digits, 'upca');
    return badCheck(p, len < 12 ? digits : undefined);
  }

  // 13 dígitos
  if (isValidGtin(digits)) return res({ code: digits, kind: 'barcode', symbology: 'ean13' });
  if (digits[0] === '2') return inStore(digits, 'ean13');
  return badCheck(digits);

  function badCheck(code: string, original?: string): CodeAnalysis {
    const expected = gtinCheckDigit(code.slice(0, -1));
    err(`Dígito verificador incorrecto en ${original ?? code}: el último dígito debería ser ${expected}.`);
    return res({ code: original ?? code, kind: 'invalid' });
  }

  function inStore(code: string, sym: Symbology): CodeAnalysis {
    const fixed = code.slice(0, -1) + gtinCheckDigit(code.slice(0, -1));
    if (prefix2 === 'error') {
      err(`Código de tienda (prefijo 2) con dígito verificador incorrecto; debería ser ${fixed}.`);
      return res({ code, kind: 'invalid' });
    }
    if (prefix2 === 'sinCodigo') {
      warn(`Código de tienda (prefijo 2) con verificador incorrecto: se imprime sin código de barras.`);
      return res({ code, kind: 'internal' });
    }
    warn(`Código de tienda (prefijo 2) con verificador incorrecto: se imprimirá como ${fixed}. Pruebe que el POS lo lea.`);
    return res({ code: fixed, kind: 'barcode', symbology: sym });
  }
}
