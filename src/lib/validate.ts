/**
 * Validación de productos: nombre vacío, precio faltante/no válido, EAN no válido o duplicado.
 */
import type { Prefix2Mode } from '../config';
import { analyzeCode, type CodeAnalysis, type Issue } from './gtin';
import { parsePrice } from './price';
import { cellText, type RawProduct } from './parse';

export interface Product {
  id: string;
  row: number;
  name: string;
  /** Texto del precio (editable). */
  priceText: string;
  price: number | null;
  /** Código tal como se leyó / editó. */
  codeText: string;
  code: CodeAnalysis;
  qty: number;
  /** Unidad normalizada para la etiqueta ("lb", "kg") o "". */
  unit: string;
  issues: Issue[];
  hasError: boolean;
}

/** Ediciones hechas por el usuario en la pantalla de revisión. */
export interface ProductEdit {
  name?: string;
  priceText?: string;
  codeText?: string;
}

export function normalizeUnit(u: string): string {
  const n = u
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (['lb', 'lbs', 'libra', 'libras'].includes(n)) return 'lb';
  if (['kg', 'kgs', 'kilo', 'kilos', 'kilogramo', 'kilogramos'].includes(n)) return 'kg';
  return '';
}

function parseQty(raw: RawProduct): { qty: number; issue?: Issue } {
  const c = raw.qtyCell;
  if (!c || c.v === null || (typeof c.v === 'string' && !c.v.trim())) return { qty: 1 };
  const n = typeof c.v === 'number' ? c.v : Number(String(c.v).trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    return { qty: 1, issue: { level: 'warning', field: 'qty', msg: `Cantidad no válida ("${cellText(c)}"); se usará 1.` } };
  }
  if (n > 500) return { qty: 500, issue: { level: 'warning', field: 'qty', msg: `Cantidad ${n} muy alta; se limitó a 500.` } };
  return { qty: n };
}

export function toProduct(raw: RawProduct, edit: ProductEdit | undefined, prefix2: Prefix2Mode): Product {
  const name = (edit?.name ?? raw.name).replace(/\s+/g, ' ').trim();
  const priceSource: unknown = edit?.priceText !== undefined ? edit.priceText : raw.priceCell?.v ?? null;
  const priceText =
    edit?.priceText ?? (raw.priceCell ? (typeof raw.priceCell.v === 'number' ? String(raw.priceCell.v) : cellText(raw.priceCell)) : '');
  const pp = parsePrice(priceSource);
  const codeText = edit?.codeText ?? raw.codeText;
  const code = analyzeCode(codeText, prefix2);
  const { qty, issue: qtyIssue } = parseQty(raw);

  const issues: Issue[] = [];
  if (!name) issues.push({ level: 'error', field: 'name', msg: 'Nombre vacío.' });
  if (pp.error) issues.push({ level: 'error', field: 'price', msg: pp.error });
  issues.push(...code.issues);
  if (qtyIssue) issues.push(qtyIssue);

  return {
    id: raw.id,
    row: raw.row,
    name,
    priceText,
    price: pp.error ? null : pp.value,
    codeText,
    code,
    qty,
    unit: normalizeUnit(raw.unit),
    issues,
    hasError: issues.some((i) => i.level === 'error'),
  };
}

/** Valida toda la lista (incluye duplicados entre filas). */
export function validateAll(raws: RawProduct[], edits: Record<string, ProductEdit>, prefix2: Prefix2Mode): Product[] {
  const products = raws.map((r) => toProduct(r, edits[r.id], prefix2));
  const byCode = new Map<string, Product[]>();
  for (const p of products) {
    if (p.code.kind === 'empty' || !p.code.code) continue;
    const k = p.code.code;
    const list = byCode.get(k);
    if (list) list.push(p);
    else byCode.set(k, [p]);
  }
  for (const [code, list] of byCode) {
    if (list.length < 2) continue;
    for (const p of list) {
      const others = list.filter((o) => o !== p).map((o) => o.row);
      p.issues.push({
        level: 'error',
        field: 'code',
        msg: `Código ${code} duplicado (también en fila${others.length > 1 ? 's' : ''} ${others.join(', ')}).`,
      });
      p.hasError = true;
    }
  }
  return products;
}

export interface ValidationSummary {
  total: number;
  errors: number;
  warnings: number;
  ok: number;
}

export function summarize(products: Product[]): ValidationSummary {
  let errors = 0;
  let warnings = 0;
  for (const p of products) {
    if (p.hasError) errors++;
    else if (p.issues.length) warnings++;
  }
  return { total: products.length, errors, warnings, ok: products.length - errors - warnings };
}
