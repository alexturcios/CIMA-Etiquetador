/** Precios en Lempiras: lectura flexible y formato "L 1,234.50". */

export interface PriceParse {
  value: number | null;
  error?: string;
}

/** Redondeo a 2 decimales evitando errores de coma flotante (1.005 → 1.01). */
export function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/**
 * Lee un precio desde número o texto.
 * Acepta: 45.9 · "45.90" · "45,90" · "L 45.90" · "L. 1,234.50" · "Lps 1.234,50" · "1,234".
 */
export function parsePrice(input: unknown): PriceParse {
  if (input === null || input === undefined) return { value: null, error: 'Falta el precio.' };
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return { value: null, error: 'Precio no válido.' };
    return checkRange(round2(input));
  }
  if (typeof input === 'boolean') return { value: null, error: 'Precio no válido.' };

  let s = String(input).trim();
  if (!s) return { value: null, error: 'Falta el precio.' };
  s = s
    .replace(/^(hnl|lps?\.?|l\.?)\s*/i, '')
    .replace(/[\s ]/g, '')
    .replace(/^\$/, '');
  const neg = /^-/.test(s) || /^\(.*\)$/.test(s);
  s = s.replace(/^[-(]|\)$/g, '');
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return { value: null, error: `Precio no válido: "${String(input).trim()}".` };

  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    // El último separador es el decimal.
    const dec = lastDot > lastComma ? '.' : ',';
    const thou = dec === '.' ? ',' : '.';
    normalized = s.split(thou).join('').replace(dec, '.');
  } else if (lastComma >= 0) {
    const parts = s.split(',');
    // "1,234" o "1,234,567" → miles (uso hondureño); "45,90" / "45,5" → decimal.
    const isThousands = parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length >= 1 && parts[0] !== '0');
    normalized = isThousands ? parts.join('') : parts.join('.');
    if (parts.length > 2 && !parts.slice(1).every((p) => p.length === 3)) return { value: null, error: `Precio no válido: "${input}".` };
  } else if (lastDot >= 0) {
    const parts = s.split('.');
    if (parts.length > 2) {
      // "1.234.567" → miles con punto
      if (!parts.slice(1).every((p) => p.length === 3)) return { value: null, error: `Precio no válido: "${input}".` };
      normalized = parts.join('');
    } else normalized = s;
  } else normalized = s;

  const v = Number(normalized);
  if (!Number.isFinite(v)) return { value: null, error: `Precio no válido: "${input}".` };
  return checkRange(round2(neg ? -v : v));
}

function checkRange(v: number): PriceParse {
  if (v <= 0) return { value: v, error: v === 0 ? 'Precio en cero.' : 'Precio negativo.' };
  if (v >= 1_000_000) return { value: v, error: 'Precio demasiado alto (¿error de captura?).' };
  return { value: v };
}

/** Formato Honduras: "L 1,234.50" (coma de miles, punto decimal). */
export function formatPrice(v: number, currency = 'L'): string {
  return `${currency ? currency + ' ' : ''}${formatAmount(v)}`;
}

export function formatAmount(v: number): string {
  const [int, dec] = round2(Math.abs(v)).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${v < 0 ? '-' : ''}${grouped}.${dec}`;
}
