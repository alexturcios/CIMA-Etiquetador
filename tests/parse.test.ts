import { existsSync, readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { buildFixtureXlsx } from '../src/lib/fixtureBook';
import { buildRawProducts, codeTextFromCell, detectColumns, readWorkbook } from '../src/lib/parse';
import { summarize, validateAll } from '../src/lib/validate';

function load(buf: ArrayBuffer, name = 'x.xlsx') {
  const [table] = readWorkbook(buf, name);
  const det = detectColumns(table);
  const raws = buildRawProducts(table, det);
  return { table, det, raws, products: validateAll(raws, {}, 'corregir') };
}

const csv = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;

describe('codeTextFromCell', () => {
  it('número grande sin notación científica', () => {
    expect(codeTextFromCell({ v: 7411000329702, w: '7.41E+12' })).toBe('7411000329702');
  });
  it('número con formato de ceros iniciales usa el texto mostrado', () => {
    expect(codeTextFromCell({ v: 12656001065, w: '012656001065', z: '000000000000' })).toBe('012656001065');
  });
  it('texto tal cual', () => {
    expect(codeTextFromCell({ v: '0123' })).toBe('0123');
  });
});

describe('fixture productos_prueba.xlsx', () => {
  const { det, raws, products } = load(buildFixtureXlsx());
  const byNote = (s: string) => products.find((p) => p.name.includes(s))!;

  it('detecta el encabezado en la fila 3 y las columnas', () => {
    expect(det.headerRow).toBe(2);
    expect(det.headers[det.mapping.code]).toBe('Código de barras');
    expect(det.headers[det.mapping.name]).toBe('Descripción');
    expect(det.headers[det.mapping.price]).toBe('Precio');
    expect(det.headers[det.mapping.qty]).toBe('Cantidad');
    expect(det.headers[det.mapping.unit]).toBe('Unidad');
    expect(det.uncertain).toBe(false);
  });

  it('omite filas en blanco', () => {
    expect(raws).toHaveLength(30);
  });

  it('número con formato científico conserva todos los dígitos', () => {
    const p = byNote('CHICHARO CLEMENTE JACQUES 220GR');
    expect(p.code.code).toBe('7501052471006');
    expect(p.hasError).toBe(false);
  });

  it('recupera ceros iniciales', () => {
    expect(byNote('COCTEL').code.code).toBe('081537200828');
    expect(byNote('MAIZ DULCE').code.code).toBe('012656001065');
    expect(byNote('CLORO').code.code).toBe('7506195163702');
  });

  it('precios como texto, con coma y con L', () => {
    expect(byNote('420GR').price).toBe(50);
    expect(byNote('ARANDANO').price).toBe(44.15);
    expect(byNote('3LT').price).toBe(1234.5);
    expect(byNote('0.25LTR').price).toBe(125);
    expect(byNote('IMPERIAL').price).toBe(21.55);
    expect(byNote('24 LATAS').price).toBe(1250);
  });

  it('marca errores', () => {
    expect(byNote('CLUB SOCIAL').hasError).toBe(true);
    expect(products.find((p) => p.name === '')!.hasError).toBe(true);
    expect(byNote('MONARCA').hasError).toBe(true);
    expect(byNote('FILA REPETIDA').hasError).toBe(true);
    expect(byNote('KETCHUP DP').hasError).toBe(true); // duplicado del anterior
    expect(byNote('DAÑADO').hasError).toBe(true);
    expect(byNote('NESCAFE').hasError).toBe(true);
    expect(byNote('LATA 354ML').hasError).toBe(true);
  });

  it('cantidades', () => {
    expect(byNote('COCA COLA 2LT').qty).toBe(3);
    expect(byNote('PET 500ML').qty).toBe(0);
    expect(byNote('FRESCA').qty).toBe(1);
    expect(byNote('FRESCA').issues.some((i) => i.field === 'qty')).toBe(true);
    expect(byNote('SOPA MAGGI').qty).toBe(2);
  });

  it('unidad por libra', () => {
    expect(byNote('CARNE DE CERDO').unit).toBe('lb');
    expect(byNote('SOPA MAGGI').unit).toBe('');
  });

  it('resumen', () => {
    const s = summarize(products);
    expect(s.total).toBe(30);
    expect(s.errors).toBe(8);
  });
});

describe('CSV', () => {
  it('conserva ceros iniciales y detecta notación científica dañada', () => {
    const { products } = load(
      csv('Nombre,Precio,EAN\nLECHE,"35,80",07501058656964\nCAFE,12.15,7.41E+12\n,,\nAGUA,10,0081537200828\n'),
      'lista.csv',
    );
    expect(products).toHaveLength(3);
    expect(products[0].code.code).toBe('7501058656964');
    expect(products[0].price).toBe(35.8);
    expect(products[1].hasError).toBe(true);
    expect(products[2].code.code).toBe('0081537200828'); // EAN-13 con 0 inicial se respeta
  });

  it('separador punto y coma, Windows-1252', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('Descripci'),
      0xf3, // ó en Windows-1252
      ...new TextEncoder().encode('n;PVP;Codigo\nAZ'),
      0xda, // Ú
      ...new TextEncoder().encode('CAR;47,95;7429905700052\n'),
    ]);
    const { products, det } = load(bytes.buffer, 'lista.csv');
    expect(det.headers[det.mapping.name]).toBe('Descripción');
    expect(products[0].name).toBe('AZÚCAR');
    expect(products[0].price).toBe(47.95);
  });
});

describe('detección de columnas', () => {
  it('CodBarra es la columna de código por defecto (con aviso si viene vacía); ignora Cantidad2/PrecioVenta2', () => {
    const aoa = [
      ['CodProducto', 'Descripcion', 'Costo', 'PrecioVenta', 'PrecioVenta2', 'Cantidad2', 'CodRapido', 'CodBarra', 'Unidad'],
      ['21', 'ACE XEDEX 1500 GRS', 50, 110, 0, 0, '', '', 'UNIDAD'],
      ['7429905700052', 'AZUCAR BLANCA EL CAÑAL 1800GR', 46.7, 47.95, 0, 0, '', '', 'UNIDAD'],
      ['2025170000000', 'CARNE DE CERDO', 38, 43, 0, 0, '', '', 'LBS'],
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet');
    const { det, products } = load(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
    expect(det.headers[det.mapping.code]).toBe('CodBarra');
    expect(det.uncertain).toBe(true);
    expect(det.reasons.join(' ')).toContain('"CodBarra" está vacía');
    expect(det.headers[det.mapping.price]).toBe('PrecioVenta');
    expect(det.headers[det.mapping.name]).toBe('Descripcion');
    expect(det.mapping.qty).toBe(-1);
    expect(det.headers[det.mapping.unit]).toBe('Unidad');
    expect(products[2].unit).toBe('lb');
  });

  it('elige CodBarra aunque exista CodProducto, y el usuario puede cambiarla', () => {
    const aoa = [
      ['CodProducto', 'Descripcion', 'PrecioVenta', 'CodBarra'],
      ['21', 'ACE XEDEX 1500 GRS', 110, '7411000329702'],
      ['7429905700052', 'AZUCAR BLANCA', 47.95, '7429905700052'],
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet');
    const [table] = readWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), 'a.xlsx');
    const det = detectColumns(table);
    expect(det.headers[det.mapping.code]).toBe('CodBarra');
    expect(det.uncertain).toBe(false);
    expect(buildRawProducts(table, det)[0].codeText).toBe('7411000329702');
    // el usuario elige CodProducto en "Cambiar columnas"
    expect(buildRawProducts(table, { headerRow: det.headerRow, mapping: { ...det.mapping, code: 0 } })[0].codeText).toBe('21');
  });

  it('marca como incierto cuando no hay encabezados reconocibles', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['A', 'B', 'C'], ['x', 1, '7411000329702']]), 'S');
    const [table] = readWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), 'a.xlsx');
    expect(detectColumns(table).uncertain).toBe(true);
  });
});

const SAMPLE = new URL('../Lista de Productos.xlsx', import.meta.url);
describe.skipIf(!existsSync(SAMPLE))('muestra real "Lista de Productos.xlsx"', () => {
  it('se lee completa sin errores de código', () => {
    const buf = readFileSync(SAMPLE);
    const { det, products } = load(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
    // CodBarra es el predeterminado; en esta exportación viene vacía → se avisa
    expect(det.headers[det.mapping.code]).toBe('CodBarra');
    expect(det.uncertain).toBe(true);
    expect(products.length).toBe(76);
  });

  it('eligiendo CodProducto se lee sin errores de código', () => {
    const buf = readFileSync(SAMPLE);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
    const [table] = readWorkbook(ab, 'Lista de Productos.xlsx');
    const det = detectColumns(table);
    const mapping = { ...det.mapping, code: det.headers.indexOf('CodProducto') };
    const products = validateAll(buildRawProducts(table, { headerRow: det.headerRow, mapping }), {}, 'corregir');
    expect(products.length).toBe(76);
    expect(products.filter((p) => p.hasError)).toEqual([]);
    expect(products.filter((p) => p.code.kind === 'barcode').length).toBe(51);
  });
});
