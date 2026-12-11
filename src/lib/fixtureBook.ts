/** Construye el libro de Excel de prueba a partir de FIXTURE_ROWS (app, pruebas y script). */
import * as XLSX from 'xlsx';
import { FIXTURE_HEADERS, FIXTURE_ROWS, FIXTURE_TITLE, type FixtureCell } from './fixtureRows.ts';

function toCell(c: FixtureCell | undefined): XLSX.CellObject | null {
  if (c === null || c === undefined) return null;
  if (typeof c === 'number') return { t: 'n', v: c };
  if (typeof c === 'string') return { t: 's', v: c };
  return { t: 'n', v: c.n, z: c.z };
}

export function buildFixtureWorkbook(): XLSX.WorkBook {
  const ws: XLSX.WorkSheet = {};
  const put = (r: number, c: number, cell: XLSX.CellObject | null) => {
    if (cell) ws[XLSX.utils.encode_cell({ r, c })] = cell;
  };
  // Fila 1: título, fila 2: vacía, fila 3: encabezados → prueba la detección del encabezado
  put(0, 0, { t: 's', v: FIXTURE_TITLE });
  FIXTURE_HEADERS.forEach((h, c) => put(2, c, { t: 's', v: h }));
  FIXTURE_ROWS.forEach((row, i) => {
    const r = 3 + i;
    put(r, 0, toCell(row.code));
    put(r, 1, toCell(row.name));
    put(r, 2, toCell(row.price));
    put(r, 3, toCell(row.qty));
    put(r, 4, toCell(row.unit));
    put(r, 5, toCell(row.note || null));
  });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 2 + FIXTURE_ROWS.length, c: FIXTURE_HEADERS.length - 1 } });
  ws['!cols'] = [{ wch: 18 }, { wch: 48 }, { wch: 12 }, { wch: 9 }, { wch: 8 }, { wch: 50 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Productos');
  return wb;
}

export function buildFixtureXlsx(): ArrayBuffer {
  return XLSX.write(buildFixtureWorkbook(), { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}
