/**
 * Configuración de la etiqueta. TODAS las medidas están en milímetros (mm)
 * salvo que el nombre diga otra cosa (dots = puntos de la impresora).
 *
 * Coordenadas: origen (0,0) en la esquina superior izquierda de la etiqueta
 * tal como se ve pegada en el borde del estante (sin rotar).
 */
export type Rotation = 0 | 90 | 180 | 270;
export type Prefix2Mode = 'corregir' | 'sinCodigo' | 'error';
export type PriceStyle = 'inline' | 'superindice';

export type LabelFormat = 'rollo' | 'hoja';

export interface LabelConfig {
  /** rollo = impresora térmica (1 bit, ZPL/TSPL); hoja = Avery 5160 en impresora de tinta (ofertas a color). */
  format: LabelFormat;
  /** Tamaño de la etiqueta troquelada. */
  widthMm: number;
  heightMm: number;
  /** Versión de los valores por defecto (para actualizar ajustes guardados). */
  version: number;
  /** Separación (gap) entre etiquetas en el rollo — sólo para ZPL/TSPL. */
  gapMm: number;
  /** Margen de seguridad en los 4 lados. */
  marginMm: number;
  /** Resolución del cabezal: 203 (8 puntos/mm) o 300 (12 puntos/mm). */
  dpi: 203 | 300 | 600;
  /** Ancho del módulo (barra más delgada) en puntos. 0 = automático (3 @203, 4 @300). */
  moduleDots: number;
  /** Rotación de la salida, por si la impresora alimenta el lado corto primero. */
  rotation: Rotation;
  /** Desplazamiento fino de todo el contenido (calibración en sitio). */
  offsetXmm: number;
  offsetYmm: number;
  /** Umbral 0–255 para convertir a 1 bit (más alto = más negro). */
  threshold: number;
  fontFamily: string;

  name: {
    xMm: number; // izquierda (normalmente = margen)
    yMm: number; // arriba (normalmente = margen)
    /** Ancho disponible; 0 = todo el ancho entre márgenes. */
    widthMm: number;
    maxLines: number;
    maxSizeMm: number;
    minSizeMm: number;
    lineHeight: number; // múltiplo del tamaño de letra
    /** Compresión horizontal mínima permitida antes de achicar la letra (1 = nunca). */
    minScaleX: number;
    bold: boolean;
  };

  price: {
    currency: string; // "L"
    style: PriceStyle;
    maxSizeMm: number;
    minSizeMm: number;
    /** Espacio entre el código de barras y el precio. */
    gapMm: number;
    /** Borde superior de la zona del precio; 0 = justo debajo del nombre. */
    topMm: number;
    /** Tamaño del sufijo de unidad ("por lb"). */
    unitSizeMm: number;
    bold: boolean;
  };

  barcode: {
    /** Borde izquierdo de la zona de silencio (quiet zone). */
    xMm: number;
    /** Borde inferior de los dígitos legibles. */
    bottomMm: number;
    barHeightMm: number;
    showText: boolean;
    textSizeMm: number;
    textGapMm: number;
    /** Cuánto bajan las barras guía (guard bars) respecto a las demás. */
    guardExtendMm: number;
  };

  /** Productos sin código de barras (código interno). */
  internalCode: {
    show: boolean;
    sizeMm: number;
    prefix: string;
  };

  /** Qué hacer con códigos de tienda (prefijo 2) con dígito verificador incorrecto. */
  prefix2: Prefix2Mode;

  /** Opciones para lenguajes de impresora. */
  /** Etiqueta de oferta a color. */
  offer: {
    /** Texto de la etiqueta verde (p.ej. OFERTA). */
    headline: string;
    /** Fecha de vencimiento por defecto (texto libre); se imprime "Oferta Exp. el …". */
    expiry: string;
    barHeightMm: number;
  };
  /** Hoja de etiquetas para impresora de tinta/láser (Avery 5160 y similares). */
  sheet: {
    name: string;
    paperWMm: number;
    paperHMm: number;
    cols: number;
    rows: number;
    /** Borde superior de la primera fila. */
    marginTopMm: number;
    /** Borde izquierdo de la primera columna. */
    marginLeftMm: number;
    /** Distancia entre el inicio de una columna y la siguiente. */
    pitchXMm: number;
    /** Distancia entre el inicio de una fila y la siguiente. */
    pitchYMm: number;
    cornerRadiusMm: number;
    /** Corrección de la impresora (se mide con la hoja de prueba). */
    offsetXmm: number;
    offsetYmm: number;
  };
  raw: {
    mode: 'bitmap' | 'nativo';
    darkness: number; // 0–30 (ZPL) / 0–15 (TSPL)
    speed: number; // pulgadas/segundo
    media: 'termica_directa' | 'transferencia';
    /** Cómo llegan los comandos a la impresora. */
    transport: 'download' | 'helper' | 'serial';
    /** Dirección del ayudante local de Windows. */
    helperUrl: string;
    /** Impresora de Windows a la que el ayudante envía en modo RAW. */
    printerName: string;
    /** IP[:puerto] de una impresora de red (si se llena, se usa en vez de printerName). */
    netHost: string;
    serialBaud: number;
    /** TSPL: invertir los bits de BITMAP si la impresora sale en negativo. */
    tsplInvert: boolean;
    /** Cortar después de cada etiqueta (sólo impresoras con cortador). */
    cutter: boolean;
  };
}

export const CONFIG_VERSION = 2;

/** Avery 5160 / Pres-a-ply 30600: Carta, 3 × 10 etiquetas de 2-5/8" × 1". */
export const AVERY_5160: LabelConfig['sheet'] = {
  name: 'Avery 5160 / Pres-a-ply 30600',
  paperWMm: 215.9,
  paperHMm: 279.4,
  cols: 3,
  rows: 10,
  marginTopMm: 12.7, // 1/2"
  marginLeftMm: 4.7625, // 3/16"
  pitchXMm: 69.85, // 2-3/4" (etiqueta 2-5/8" + separación 1/8")
  pitchYMm: 25.4, // 1"
  cornerRadiusMm: 1.6,
  offsetXmm: 0,
  offsetYmm: 0,
};

/**
 * Rollo térmico Rongta RP310: etiquetas de 80.2 × 35 mm, separación 3 mm,
 * una sobre otra (el lado de 80.2 mm a lo ancho del cabezal → rotación 0°).
 */
export const ROLL_CONFIG: LabelConfig = {
  format: 'rollo',
  widthMm: 80.2,
  heightMm: 35,
  version: CONFIG_VERSION,
  gapMm: 3,
  marginMm: 2,
  dpi: 203,
  moduleDots: 0,
  rotation: 0,
  offsetXmm: 0,
  offsetYmm: 0,
  threshold: 150,
  fontFamily: 'Arial, Helvetica, sans-serif',

  name: {
    xMm: 2,
    yMm: 1.8,
    widthMm: 0,
    maxLines: 2,
    maxSizeMm: 4.4,
    minSizeMm: 2.6,
    lineHeight: 1.08,
    minScaleX: 0.8,
    bold: true,
  },

  price: {
    currency: 'L',
    style: 'inline',
    maxSizeMm: 16,
    minSizeMm: 4,
    gapMm: 1.5,
    topMm: 0,
    unitSizeMm: 2.8,
    bold: true,
  },

  barcode: {
    xMm: 2,
    bottomMm: 33,
    barHeightMm: 15,
    showText: true,
    textSizeMm: 2.5,
    textGapMm: 0.3,
    guardExtendMm: 1.3,
  },

  internalCode: {
    show: true,
    sizeMm: 3,
    prefix: 'Cód. ',
  },

  prefix2: 'corregir',

  offer: { headline: 'OFERTA', expiry: '', barHeightMm: 13 },

  sheet: AVERY_5160,

  raw: {
    mode: 'bitmap',
    darkness: 15,
    speed: 3,
    media: 'termica_directa',
    transport: 'helper',
    helperUrl: 'http://localhost:9310',
    printerName: '',
    netHost: '',
    serialBaud: 9600,
    tsplInvert: false,
    cutter: false,
  },
};

/** Puntos por milímetro reales del cabezal (203 dpi = 8 p/mm, 300 dpi = 12 p/mm). */
export function dotsPerMm(cfg: Pick<LabelConfig, 'dpi'>): number {
  return cfg.dpi === 600 ? 24 : cfg.dpi === 300 ? 12 : 8;
}

export function moduleDots(cfg: Pick<LabelConfig, 'dpi' | 'moduleDots'>): number {
  if (cfg.moduleDots > 0) return Math.round(cfg.moduleDots);
  return cfg.dpi === 600 ? 8 : cfg.dpi === 300 ? 4 : 3;
}

/** Tamaño de la etiqueta (sin rotar) en puntos. */
export function labelDots(cfg: LabelConfig): { w: number; h: number } {
  const dpm = dotsPerMm(cfg);
  return { w: Math.round(cfg.widthMm * dpm), h: Math.round(cfg.heightMm * dpm) };
}

export function isRotated90(cfg: Pick<LabelConfig, 'rotation'>): boolean {
  return cfg.rotation === 90 || cfg.rotation === 270;
}

/** Une recursivamente un objeto parcial (p.ej. guardado en localStorage) con los valores por defecto. */
export function mergeConfig(base: LabelConfig, patch: unknown): LabelConfig {
  if (patch && typeof patch === 'object') {
    const p = { ...(patch as Record<string, unknown>) };
    const v = typeof p.version === 'number' ? p.version : 1;
    // v2: etiquetas de 80×40 mm con el contenido abajo (corrimiento vertical 9.75 mm)
    if (v < 2) {
      delete p.heightMm;
      delete p.offsetYmm;
    }
    p.version = CONFIG_VERSION;
    patch = p;
  }
  return deepMerge(base, patch) as LabelConfig;
}

function deepMerge(base: unknown, patch: unknown): unknown {
  if (patch === undefined || patch === null) return structuredClone(base);
  if (typeof base !== 'object' || base === null) {
    return typeof patch === typeof base ? patch : base;
  }
  if (typeof patch !== 'object') return structuredClone(base);
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(base as object)) {
    out[k] = deepMerge((base as Record<string, unknown>)[k], (patch as Record<string, unknown>)[k]);
  }
  return out;
}

/**
 * Valores por defecto de esta versión: etiqueta Avery 5160 (66.675 × 25.4 mm) en impresora de tinta.
 * Se dibuja a 600 dpi (24 puntos/mm); módulo de 7 puntos = 0.29 mm (EAN al 88 %).
 */
export const DEFAULT_CONFIG: LabelConfig = mergeConfig(ROLL_CONFIG, {
  version: CONFIG_VERSION,
  format: 'hoja',
  gapMm: 3,
  offer: { barHeightMm: 8 },
  widthMm: 66.675,
  heightMm: 25.4,
  dpi: 600,
  moduleDots: 7,
  rotation: 0,
  offsetXmm: 0,
  offsetYmm: 0,
  marginMm: 1.5,
  threshold: 140,
  name: { xMm: 1.6, yMm: 1.4, maxLines: 2, maxSizeMm: 3.3, minSizeMm: 2.1, lineHeight: 1.05, minScaleX: 0.75 },
  price: { maxSizeMm: 10, minSizeMm: 3.2, gapMm: 1.2, unitSizeMm: 2.1 },
  barcode: { xMm: 1.5, bottomMm: 23.9, barHeightMm: 10.5, textSizeMm: 2.1, textGapMm: 0.2, guardExtendMm: 1 },
  internalCode: { sizeMm: 2.4 },
});

/** Valores por defecto de cada formato. */
export const FORMAT_DEFAULTS: Record<LabelFormat, LabelConfig> = { rollo: ROLL_CONFIG, hoja: DEFAULT_CONFIG };
