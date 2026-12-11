/**
 * Datos de prueba con todos los casos difíciles. Se usan para:
 *  - generar fixtures/productos_prueba.xlsx (npm run fixtures)
 *  - el botón "Cargar datos de prueba" de la app
 *  - las pruebas de lectura de Excel
 *
 * Sin imports a propósito: el script de fixtures lo carga directo con Node.
 */

/** Celda: texto, número, número con formato de Excel, o vacía. */
export type FixtureCell = string | number | null | { n: number; z: string };

export interface FixtureRow {
  code: FixtureCell;
  name: FixtureCell;
  price: FixtureCell;
  qty?: FixtureCell;
  unit?: FixtureCell;
  /** Qué caso prueba (va en una columna "Nota" que la app ignora). */
  note: string;
}

export const FIXTURE_TITLE = 'LISTA DE PRECIOS — SUPERMERCADO (archivo de prueba)';
export const FIXTURE_HEADERS = ['Código de barras', 'Descripción', 'Precio', 'Cantidad', 'Unidad', 'Nota'];

export const FIXTURE_ROWS: FixtureRow[] = [
  { code: '7411000329702', name: 'SALSA DE TOMATE NATURAS KETCHUP DP 385GR', price: 51.15, note: 'EAN-13 como texto (normal)' },
  { code: 7422110101331, name: 'CERVEZA BARENA LATA 473ML', price: 33.9, note: 'EAN-13 guardado como número' },
  { code: { n: 7501052471006, z: '0.00E+00' }, name: 'CHICHARO CLEMENTE JACQUES 220GR', price: 50, note: 'Número mostrado como 7.50E+12' },
  { code: 81537200828, name: 'COCTEL D/VEGET MARINERO C/ALMEJ/PIC 250ML', price: 22.15, note: 'UPC-A sin el 0 inicial (11 dígitos)' },
  { code: '750 1052 471013', name: 'CHICHARO CLEMENTE JACQUES 420GR', price: '50.00', note: 'Código con espacios, precio como texto' },
  { code: '7406189005431', name: 'JUGO DEL MONTE ARANDANO 1000ML', price: '44,15', note: 'Precio con coma decimal' },
  { code: '8007150902781', name: 'ACEITE OLITALIA DE OLIVA EXTRA VIRGEN 3LT', price: 'L 1,234.50', note: 'Precio con L y miles' },
  { code: '8007150901784', name: 'OLITALIA ACEITE OLIVA EXTRAVIRGEN 0.25LTR', price: 'L. 125', note: 'Precio "L. 125"' },
  { code: '7622201717537', name: 'GALLETA SALADA CLUB SOCIAL ORIGINAL 216GR', price: null, note: 'ERROR: falta precio' },
  { code: '7441001601132', name: '', price: 56.1, note: 'ERROR: nombre vacío' },
  { code: '7401006713309', name: 'PAN MOLDE MONARCA 540GR', price: 53.5, note: 'ERROR: dígito verificador incorrecto' },
  { code: '7411000329702', name: 'SALSA DE TOMATE (FILA REPETIDA)', price: 51.15, note: 'ERROR: EAN duplicado (fila 4)' },
  { code: '96385074', name: 'PRODUCTO CON EAN-8', price: 12.5, note: 'EAN-8' },
  { code: '03456217', name: 'CERVEZA MILLER DRAFT BOTELLA 12OZ', price: 45.9, note: 'UPC-E (8 dígitos con 0)' },
  { code: '2025170000000', name: 'CARNE DE CERDO CON HUESO EN CUBOS', price: 43, unit: 'LBS', note: 'Código de tienda (prefijo 2) con verificador malo; por libra' },
  { code: '2045061000000', name: 'POLLO REY ENTERO FRESCO LB', price: 40.55, unit: 'LBS', note: 'Prefijo 2 válido; por libra' },
  { code: '21', name: 'ACE XEDEX 1500 GRS', price: 110, note: 'Código interno corto (sin código de barras)' },
  {
    code: '750894600106',
    name: 'TAJADAS DE PLATANO VERDE ZAMBOS CON CHICHARRON Y LIMON EDICION ESPECIAL FAMILIAR 380GR',
    price: 42.8,
    note: 'Nombre muy largo (se reduce / elipsis)',
  },
  { code: '7429905700052', name: 'AZÚCAR BLANCA EL CAÑAL 1800GR — ÑANDÚ', price: 47.95, note: 'Acentos y Ñ' },
  { code: '784562010508', name: 'REFRESCO COCA COLA 2LT', price: 53.75, qty: 3, note: 'Cantidad 3 etiquetas' },
  { code: '784562010652', name: 'REFRESCO COCA COLA PET 500ML', price: 20.6, qty: 0, note: 'Cantidad 0 (no se imprime)' },
  { code: '784562023355', name: 'REFRESCO FRESCA 500ML', price: 23.6, qty: 'dos', note: 'Cantidad no válida → 1' },
  { code: '7.41E+12', name: 'PRODUCTO CON CÓDIGO DAÑADO POR EXCEL', price: 10, note: 'ERROR: notación científica, dígitos perdidos' },
  { code: '784562403058', name: 'CERVEZA IMPERIAL LATA 12OZ', price: 21.5504, note: 'Precio con 4 decimales → 21.55' },
  { code: '7501058656964', name: 'MEZCLA EN POLVO NESCAFE CLASICO 3 EN 1 20GR', price: 0, note: 'ERROR: precio en cero' },
  { code: null, name: null, price: null, note: '' },
  { code: "'07506195163702", name: 'CLORO MAGIA BLANCA POPULINO 200ML', price: 6.2, note: "Apóstrofo + GTIN-14 con 0 inicial" },
  { code: { n: 12656001065, z: '000000000000' }, name: 'MAIZ DULCE ELMIGO EN GRANO LATA 240GR', price: 26.9, note: 'Número con formato de ceros (012656001065)' },
  { code: '7422110101348', name: 'CAJA CERVEZA SALVA VIDA 24 LATAS 16OZ', price: '1,250', note: 'Precio "1,250" (miles sin decimales)' },
  { code: '7411001800231', name: 'REFRESCO COCA COLA LATA 354ML', price: '-21.80', note: 'ERROR: precio negativo' },
  { code: '7613035396203', name: 'SOPA MAGGI CON FIDEO 55GR', price: 8.75, qty: 2, note: 'Normal, 2 etiquetas' },
];
