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

export interface LabelConfig {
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
  dpi: 203 | 300;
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

export const DEFAULT_CONFIG: LabelConfig = {
  widthMm: 80,
  heightMm: 40,
  version: CONFIG_VERSION,
  gapMm: 3,
  marginMm: 1.5,
  dpi: 203,
  moduleDots: 0,
  rotation: 0,
  offsetXmm: 0,
  offsetYmm: 9.75,
  threshold: 150,
  fontFamily: 'Arial, Helvetica, sans-serif',

  name: {
    xMm: 1.5,
    yMm: 1.5,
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
    maxSizeMm: 14,
    minSizeMm: 4,
    gapMm: 1.5,
    topMm: 0,
    unitSizeMm: 2.8,
    bold: true,
  },

  barcode: {
    xMm: 1.5,
    bottomMm: 28.5,
    barHeightMm: 13,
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

  raw: {
    mode: 'bitmap',
    darkness: 15,
    speed: 3,
    media: 'termica_directa',
    transport: 'download',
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
  return cfg.dpi === 300 ? 12 : 8;
}

export function moduleDots(cfg: Pick<LabelConfig, 'dpi' | 'moduleDots'>): number {
  if (cfg.moduleDots > 0) return Math.round(cfg.moduleDots);
  return cfg.dpi === 300 ? 4 : 3;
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
