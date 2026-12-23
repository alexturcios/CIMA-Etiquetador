/**
 * Lectura de Excel/CSV con SheetJS, detección de columnas y armado de filas de producto.
 */
import * as XLSX from 'xlsx';

export interface Cell {
  /** Valor crudo: número, texto, booleano o null. */
  v: string | number | boolean | null;
  /** Texto formateado tal como lo muestra Excel (si existe). */
  w?: string;
  /** Formato de número de Excel. */
  z?: string;
}

export interface SheetTable {
  name: string;
  rows: (Cell | null)[][];
}

export type FieldKey = 'name' | 'price' | 'code' | 'qty' | 'unit';
export const REQUIRED_FIELDS: FieldKey[] = ['name', 'price', 'code'];
export const FIELD_LABELS: Record<FieldKey, string> = {
  name: 'Nombre del producto',
  price: 'Precio',
  code: 'Código de barras (EAN)',
  qty: 'Cantidad de etiquetas (opcional)',
  unit: 'Unidad de venta (opcional)',
};

/** Columna asignada a cada campo (índice de columna) o -1. */
export type Mapping = Record<FieldKey, number>;

export interface Detection {
  headerRow: number;
  headers: string[];
  mapping: Mapping;
  /** true si la detección no es confiable y conviene mostrar el paso de mapeo. */
  uncertain: boolean;
  reasons: string[];
}

export interface RawProduct {
  id: string;
  /** Número de fila en Excel (1 = primera fila). */
  row: number;
  name: string;
  priceCell: Cell | null;
  codeText: string;
  qtyCell: Cell | null;
  unit: string;
}

// ---------------------------------------------------------------- lectura

export function readWorkbook(data: ArrayBuffer, fileName: string): SheetTable[] {
  const isCsv = /\.(csv|txt|tsv)$/i.test(fileName);
  let wb: XLSX.WorkBook;
  if (isCsv) {
    const text = decodeText(new Uint8Array(data));
    // raw: true → todo como texto (conserva ceros iniciales y notación científica tal cual).
    wb = XLSX.read(text, { type: 'string', raw: true, dense: false });
  } else {
    wb = XLSX.read(data, { type: 'array', cellNF: true, cellText: true, cellDates: false });
  }
  return wb.SheetNames.map((name) => sheetToTable(wb.Sheets[name], name)).filter((t) => t.rows.length > 0);
}

/** UTF-8 si es válido; si no, Windows-1252 (CSV exportado por Excel en español). */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function sheetToTable(ws: XLSX.WorkSheet, name: string): SheetTable {
  const ref = ws['!ref'];
  if (!ref) return { name, rows: [] };
  const range = XLSX.utils.decode_range(ref);
  const rows: (Cell | null)[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: (Cell | null)[] = [];
    for (let c = 0; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
      if (!cell || cell.t === 'z' || cell.v === undefined) {
        row.push(null);
        continue;
      }
      let v: Cell['v'];
      if (cell.t === 'n' || cell.t === 'b') v = cell.v as number | boolean;
      else if (cell.t === 'd') v = String(cell.w ?? cell.v);
      else if (cell.t === 'e') v = null;
      else v = String(cell.v);
      row.push({ v, w: cell.w, z: typeof cell.z === 'string' ? cell.z : undefined });
    }
    rows.push(row);
  }
  // quitar filas vacías al final
  while (rows.length && rows[rows.length - 1].every(isEmptyCell)) rows.pop();
  return { name, rows };
}

export function isEmptyCell(c: Cell | null | undefined): boolean {
  return !c || c.v === null || (typeof c.v === 'string' && c.v.trim() === '');
}

export function cellText(c: Cell | null | undefined): string {
  if (!c || c.v === null) return '';
  if (typeof c.v === 'number') return c.w ?? String(c.v);
  return String(c.v).replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------- detección

export function normalizeHeader(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

interface FieldRule {
  exact: string[];
  contains: string[];
  reject: RegExp[];
}

const RULES: Record<FieldKey, FieldRule> = {
  name: {
    exact: ['descripcion', 'nombre', 'producto', 'nombreproducto', 'nombredelproducto', 'descripcionproducto', 'articulo', 'detalle', 'item', 'description', 'name'],
    contains: ['descrip', 'nombre', 'producto', 'articulo'],
    reject: [/^cod/, /codigo/, /^id/, /precio/, /cantidad/],
  },
  price: {
    exact: ['precio', 'pvp', 'precioventa', 'preciodeventa', 'preciopublico', 'precioalpublico', 'precioventa1', 'precio1', 'preciounitario', 'preciofinal', 'pventa', 'venta', 'price'],
    contains: ['precio', 'pvp'],
    reject: [/costo/, /[2-9]$/, /anterior/, /compra/],
  },
  code: {
    exact: ['ean', 'ean13', 'codigodebarras', 'codigobarras', 'codigobarra', 'codbarra', 'codbarras', 'codigodebarra', 'barcode', 'upc', 'gtin', 'codigo', 'codproducto', 'codigoproducto', 'cod', 'sku', 'plu'],
    contains: ['barra', 'ean', 'upc', 'gtin', 'codigo', 'cod'],
    reject: [/rapido/, /categoria/, /proveedor/],
  },
  qty: {
    exact: ['cantidad', 'cant', 'qty', 'etiquetas', 'cantidadetiquetas', 'numetiquetas', 'numerodeetiquetas', 'copias', 'cantidaddeetiquetas'],
    contains: ['etiqueta'],
    reject: [/\d$/],
  },
  unit: {
    exact: ['unidad', 'um', 'unidadmedida', 'unidaddemedida', 'medida', 'unidadventa', 'presentacion'],
    contains: [],
    reject: [],
  },
};

/** Encabezados que se eligen siempre como código de barras por defecto (CodBarra). */
const PREFERRED_CODE = ['codbarra', 'codbarras', 'codigobarra', 'codigobarras', 'codigodebarra', 'codigodebarras'];

function headerScore(field: FieldKey, h: string): number {
  const n = normalizeHeader(h);
  if (!n) return 0;
  const rule = RULES[field];
  const i = rule.exact.indexOf(n);
  if (i >= 0) return 100 - i;
  if (rule.reject.some((re) => re.test(n))) return 0;
  if (rule.contains.some((c) => n.includes(c))) return 40;
  return 0;
}

/** Fracción (0–1) de celdas no vacías de la columna que "se ven" como el campo. */
function contentScore(field: FieldKey, cells: (Cell | null)[]): { frac: number; filled: number } {
  const filled = cells.filter((c) => !isEmptyCell(c));
  if (!filled.length) return { frac: 0, filled: 0 };
  let ok = 0;
  for (const c of filled) {
    const t = cellText(c);
    if (field === 'code') {
      if (typeof c!.v === 'number' || /^[\d\s'.,eE+-]{1,20}$/.test(t)) ok++;
    } else if (field === 'price') {
      if (typeof c!.v === 'number' || /^\s*(l\.?|lps\.?)?\s*[\d.,]+\s*$/i.test(t)) ok++;
    } else if (field === 'name') {
      if (typeof c!.v === 'string' && /[a-záéíóúñ]/i.test(t) && t.length >= 2) ok++;
    } else if (field === 'qty') {
      if (typeof c!.v === 'number' || /^\d+$/.test(t)) ok++;
    } else ok++;
  }
  return { frac: ok / filled.length, filled: filled.length };
}

export function findHeaderRow(table: SheetTable): number {
  let best = 0;
  let bestScore = -1;
  const limit = Math.min(table.rows.length, 15);
  for (let r = 0; r < limit; r++) {
    const row = table.rows[r];
    let score = 0;
    for (const c of row) {
      if (!c || typeof c.v !== 'string') continue;
      const s = Math.max(...(Object.keys(RULES) as FieldKey[]).map((f) => headerScore(f, c.v as string)));
      if (s > 0) score += s >= 60 ? 3 : 1;
    }
    if (score > bestScore) {
      best = r;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : 0;
}

export function headersOf(table: SheetTable, headerRow: number): string[] {
  const row = table.rows[headerRow] ?? [];
  const width = Math.max(...table.rows.map((r) => r.length), 0);
  return Array.from({ length: width }, (_, i) => cellText(row[i]) || `Columna ${colLetter(i)}`);
}

export function colLetter(i: number): string {
  return XLSX.utils.encode_col(i);
}

export function detectColumns(table: SheetTable, headerRow = findHeaderRow(table)): Detection {
  const headers = headersOf(table, headerRow);
  const body = table.rows.slice(headerRow + 1, headerRow + 201);
  const reasons: string[] = [];
  const mapping: Mapping = { name: -1, price: -1, code: -1, qty: -1, unit: -1 };
  const used = new Set<number>();
  let uncertain = false;

  // Columna "CodBarra" (o equivalente): es la de código por defecto; el usuario puede cambiarla.
  const preferred = headers.findIndex((h) => PREFERRED_CODE.includes(normalizeHeader(h)));
  if (preferred >= 0) {
    mapping.code = preferred;
    used.add(preferred);
    const { filled } = contentScore('code', body.map((r) => r[preferred] ?? null));
    if (filled === 0 && body.length > 0) {
      uncertain = true;
      reasons.push(`La columna "${headers[preferred]}" está vacía: elija otra columna para el código de barras si hace falta.`);
    }
  }

  // Orden: código y precio primero (más específicos), luego nombre.
  for (const field of ['code', 'price', 'name', 'qty', 'unit'] as FieldKey[]) {
    if (field === 'code' && preferred >= 0) continue;
    let best = -1;
    let bestScore = 0;
    let bestExact = false;
    let bestFrac = 0;
    headers.forEach((h, col) => {
      if (used.has(col)) return;
      const hs = headerScore(field, h);
      if (hs === 0) return;
      const { frac, filled } = contentScore(field, body.map((r) => r[col] ?? null));
      if (filled === 0 && body.length > 0) return; // columna vacía: no sirve (p.ej. "CodBarra" vacío)
      const score = hs * (0.3 + 0.7 * frac);
      if (score > bestScore) {
        best = col;
        bestScore = score;
        bestExact = hs >= 60;
        bestFrac = frac;
      }
    });
    if (best >= 0) {
      mapping[field] = best;
      used.add(best);
      if (REQUIRED_FIELDS.includes(field) && (!bestExact || bestFrac < 0.6)) {
        uncertain = true;
        reasons.push(`No estoy seguro de la columna para "${FIELD_LABELS[field]}" (se eligió "${headers[best]}").`);
      }
    } else if (REQUIRED_FIELDS.includes(field)) {
      uncertain = true;
      reasons.push(`No se encontró la columna "${FIELD_LABELS[field]}".`);
    }
  }
  return { headerRow, headers, mapping, uncertain, reasons };
}

/** Firma de encabezados para recordar el mapeo de un mismo formato de archivo. */
export function headerSignature(headers: string[]): string {
  return headers.map(normalizeHeader).join('|');
}

// ---------------------------------------------------------------- filas

/**
 * Texto de un código desde la celda, intentando no perder información:
 * - número entero → todos sus dígitos (sin notación científica)
 * - si el formato de Excel muestra ceros a la izquierda ("0000000000000") se usa el texto mostrado
 */
export function codeTextFromCell(c: Cell | null): string {
  if (!c || c.v === null) return '';
  if (typeof c.v === 'number') {
    const v = c.v;
    let s: string;
    if (Number.isInteger(v) && Math.abs(v) < 1e21) s = BigInt(v).toString();
    else s = String(v);
    const w = (c.w ?? '').trim();
    if (/^\d+$/.test(w) && w.length > s.length && w.endsWith(s)) return w; // formato con ceros
    return s;
  }
  return String(c.v).trim();
}

export function buildRawProducts(table: SheetTable, det: Pick<Detection, 'headerRow' | 'mapping'>): RawProduct[] {
  const { headerRow, mapping } = det;
  const out: RawProduct[] = [];
  const get = (row: (Cell | null)[], k: FieldKey) => (mapping[k] >= 0 ? row[mapping[k]] ?? null : null);
  for (let r = headerRow + 1; r < table.rows.length; r++) {
    const row = table.rows[r];
    const used = (Object.keys(mapping) as FieldKey[]).filter((k) => mapping[k] >= 0).map((k) => get(row, k));
    if (used.every(isEmptyCell)) continue; // fila en blanco
    out.push({
      id: `r${r + 1}`,
      row: r + 1,
      name: cellText(get(row, 'name')),
      priceCell: get(row, 'price'),
      codeText: codeTextFromCell(get(row, 'code')),
      qtyCell: get(row, 'qty'),
      unit: cellText(get(row, 'unit')),
    });
  }
  return out;
}
