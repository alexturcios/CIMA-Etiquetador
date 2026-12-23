import { useState } from 'preact/hooks';
import { dotsPerMm, FORMAT_DEFAULTS, moduleDots, type LabelConfig, type LabelFormat } from '../config';
import { barcodeGeometry, totalModules } from '../lib/barcode';
import type { LabelData } from '../lib/render';
import { LabelPreview } from './LabelPreview';

interface Field {
  path: string;
  label: string;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  kind?: 'number' | 'select' | 'check' | 'text';
  options?: [string | number, string][];
  help?: string;
}

const SECTIONS: { title: string; only?: LabelFormat; fields: Field[] }[] = [
  {
    title: 'Impresora térmica',
    only: 'rollo',
    fields: [
      { path: 'dpi', label: 'Resolución', kind: 'select', options: [[203, '203 dpi (8 puntos/mm)'], [300, '300 dpi (12 puntos/mm)']] },
      { path: 'moduleDots', label: 'Ancho de barra (módulo)', unit: 'puntos', step: 1, min: 0, max: 8, help: '0 = automático (3 a 203 dpi, 4 a 300 dpi)' },
      { path: 'rotation', label: 'Rotación de salida', kind: 'select', options: [[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']], help: 'Etiquetas una sobre otra = 0°. Si sale de cabeza, 180°.' },
      { path: 'offsetXmm', label: 'Corrimiento horizontal', unit: 'mm', step: 0.25, help: 'Positivo = a la derecha' },
      { path: 'offsetYmm', label: 'Corrimiento vertical', unit: 'mm', step: 0.25, help: 'Positivo = hacia abajo' },
      { path: 'threshold', label: 'Umbral de negro (1 bit)', step: 5, min: 40, max: 250, help: 'Más alto = texto más grueso' },
      { path: 'gapMm', label: 'Separación entre etiquetas (gap)', unit: 'mm', step: 0.5 },
    ],
  },
  {
    title: 'Etiquetas de oferta',
    fields: [
      { path: 'offer.headline', label: 'Texto de la etiqueta verde', kind: 'text', help: 'Ej.: OFERTA, PROMO, LIQUIDACIÓN' },
      { path: 'offer.expiry', label: 'Fecha de vencimiento por defecto', kind: 'text', help: 'Se imprime "Oferta Exp. el …". Ej.: 31/12/2026. Vacío = no se imprime. Cada producto puede tener su propia fecha.' },
      { path: 'offer.barHeightMm', label: 'Altura de barras en ofertas', unit: 'mm', step: 0.5 },
    ],
  },
  {
    title: 'Hoja de etiquetas',
    only: 'hoja',
    fields: [
      { path: 'sheet.offsetXmm', label: 'Corrección horizontal de la impresora', unit: 'mm', step: 0.25, help: 'Positivo = a la derecha' },
      { path: 'sheet.offsetYmm', label: 'Corrección vertical de la impresora', unit: 'mm', step: 0.25, help: 'Positivo = hacia abajo' },
      { path: 'sheet.cols', label: 'Columnas', step: 1, min: 1, max: 10 },
      { path: 'sheet.rows', label: 'Filas', step: 1, min: 1, max: 30 },
      { path: 'sheet.marginTopMm', label: 'Margen superior (hasta la 1.ª fila)', unit: 'mm', step: 0.1 },
      { path: 'sheet.marginLeftMm', label: 'Margen izquierdo (hasta la 1.ª columna)', unit: 'mm', step: 0.1 },
      { path: 'sheet.pitchXMm', label: 'Paso horizontal (inicio a inicio)', unit: 'mm', step: 0.05 },
      { path: 'sheet.pitchYMm', label: 'Paso vertical (inicio a inicio)', unit: 'mm', step: 0.05 },
    ],
  },
  {
    title: 'Impresión',
    only: 'hoja',
    fields: [
      { path: 'dpi', label: 'Resolución de dibujo', kind: 'select', options: [[600, '600 dpi (24 puntos/mm)'], [300, '300 dpi (12 puntos/mm)']] },
      { path: 'moduleDots', label: 'Ancho de barra (módulo)', unit: 'puntos', step: 1, min: 0, max: 12, help: '0 = automático. A 600 dpi: 7 = 0.29 mm, 8 = 0.33 mm (100 %)' },
      { path: 'offsetXmm', label: 'Mover contenido dentro de la etiqueta (horizontal)', unit: 'mm', step: 0.25 },
      { path: 'offsetYmm', label: 'Mover contenido dentro de la etiqueta (vertical)', unit: 'mm', step: 0.25 },
      { path: 'threshold', label: 'Umbral de negro (1 bit)', step: 5, min: 40, max: 250, help: 'Más alto = texto más grueso' },
    ],
  },
  {
    title: 'Etiqueta',
    fields: [
      { path: 'widthMm', label: 'Ancho', unit: 'mm', step: 0.1 },
      { path: 'heightMm', label: 'Alto', unit: 'mm', step: 0.1 },
      { path: 'marginMm', label: 'Margen', unit: 'mm', step: 0.25 },
      { path: 'fontFamily', label: 'Tipo de letra', kind: 'text' },
    ],
  },
  {
    title: 'Nombre del producto',
    fields: [
      { path: 'name.xMm', label: 'Posición X', unit: 'mm', step: 0.25 },
      { path: 'name.yMm', label: 'Posición Y', unit: 'mm', step: 0.25 },
      { path: 'name.widthMm', label: 'Ancho', unit: 'mm', step: 1, help: '0 = todo el ancho' },
      { path: 'name.maxLines', label: 'Líneas máximas', step: 1, min: 1, max: 3 },
      { path: 'name.maxSizeMm', label: 'Letra máxima', unit: 'mm', step: 0.1 },
      { path: 'name.minSizeMm', label: 'Letra mínima', unit: 'mm', step: 0.1 },
      { path: 'name.lineHeight', label: 'Interlineado', step: 0.02 },
      { path: 'name.minScaleX', label: 'Compresión horizontal mínima', step: 0.05, min: 0.5, max: 1 },
      { path: 'name.bold', label: 'Negrita', kind: 'check' },
    ],
  },
  {
    title: 'Precio',
    fields: [
      { path: 'price.currency', label: 'Moneda', kind: 'text' },
      { path: 'price.style', label: 'Estilo', kind: 'select', options: [['inline', 'L 45.90'], ['superindice', 'L 45⁹⁰ (decimales pequeños)']] },
      { path: 'price.maxSizeMm', label: 'Letra máxima', unit: 'mm', step: 0.5 },
      { path: 'price.minSizeMm', label: 'Letra mínima', unit: 'mm', step: 0.5 },
      { path: 'price.topMm', label: 'Borde superior', unit: 'mm', step: 0.5, help: '0 = debajo del nombre' },
      { path: 'price.gapMm', label: 'Separación del código', unit: 'mm', step: 0.25 },
      { path: 'price.unitSizeMm', label: 'Letra de "por lb"', unit: 'mm', step: 0.1 },
      { path: 'price.bold', label: 'Negrita', kind: 'check' },
    ],
  },
  {
    title: 'Código de barras',
    fields: [
      { path: 'barcode.xMm', label: 'Inicio (zona de silencio)', unit: 'mm', step: 0.25 },
      { path: 'barcode.bottomMm', label: 'Borde inferior', unit: 'mm', step: 0.25 },
      { path: 'barcode.barHeightMm', label: 'Altura de barras', unit: 'mm', step: 0.5 },
      { path: 'barcode.showText', label: 'Mostrar dígitos', kind: 'check' },
      { path: 'barcode.textSizeMm', label: 'Letra de dígitos', unit: 'mm', step: 0.1 },
      { path: 'barcode.textGapMm', label: 'Espacio barras-dígitos', unit: 'mm', step: 0.1 },
      { path: 'barcode.guardExtendMm', label: 'Extensión barras guía', unit: 'mm', step: 0.1 },
    ],
  },
  {
    title: 'Productos sin código de barras',
    fields: [
      { path: 'internalCode.show', label: 'Mostrar código interno', kind: 'check' },
      { path: 'internalCode.prefix', label: 'Prefijo', kind: 'text' },
      { path: 'internalCode.sizeMm', label: 'Letra', unit: 'mm', step: 0.1 },
      {
        path: 'prefix2',
        label: 'Códigos de tienda (prefijo 2) con verificador incorrecto',
        kind: 'select',
        options: [
          ['corregir', 'Corregir el dígito verificador e imprimir'],
          ['sinCodigo', 'Imprimir sin código de barras'],
          ['error', 'Marcar como error'],
        ],
      },
    ],
  },
];

function getPath(o: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown>)?.[k], o);
}

function setPath<T>(o: T, path: string, v: unknown): T {
  const keys = path.split('.');
  const clone = structuredClone(o) as Record<string, unknown>;
  let cur = clone;
  for (const k of keys.slice(0, -1)) cur = cur[k] as Record<string, unknown>;
  cur[keys[keys.length - 1]] = v;
  return clone as T;
}

interface Props {
  cfg: LabelConfig;
  setCfg: (c: LabelConfig) => void;
  sample: LabelData;
  screenScale: number;
  setScreenScale: (n: number) => void;
  onClose: () => void;
}

export function Settings({ cfg, setCfg, sample, screenScale, setScreenScale, onClose }: Props) {
  const [warn, setWarn] = useState<string[]>([]);
  const md = moduleDots(cfg);
  const dpm = dotsPerMm(cfg);
  let bcInfo = '';
  try {
    const g = barcodeGeometry('ean13', '7411000329702');
    bcInfo = `EAN-13 con zonas de silencio: ${((totalModules(g) * md) / dpm).toFixed(2)} mm (${totalModules(g) * md} puntos)`;
  } catch {
    /* ignorar */
  }

  const onChange = (f: Field, raw: string | boolean) => {
    const cur = getPath(cfg, f.path);
    let v: unknown = raw;
    if (f.kind === 'check') v = raw;
    else if (typeof cur === 'number') {
      const n = Number(String(raw).replace(',', '.'));
      if (!Number.isFinite(n)) return;
      v = n;
    }
    setCfg(setPath(cfg, f.path, v));
  };

  return (
    <div class="modal-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal settings" role="dialog" aria-label="Ajustes de etiqueta">
        <div class="modal-head">
          <h2>Ajustes de etiqueta</h2>
          <button class="btn" type="button" onClick={onClose}>
            Cerrar ✕
          </button>
        </div>
        <div class="settings-preview">
          <LabelPreview data={sample} cfg={cfg} onWarnings={setWarn} />
          <div class="muted small">
            {Math.round(cfg.widthMm * dpm)} × {Math.round(cfg.heightMm * dpm)} puntos · módulo {md} puntos = {(md / dpm).toFixed(3)} mm · {bcInfo}
          </div>
          {warn.map((w) => (
            <div class="alert alert-warn small" key={w}>
              {w}
            </div>
          ))}
        </div>
        <div class="settings-body">
          {SECTIONS.filter((s) => !s.only || s.only === cfg.format).map((s) => (
            <fieldset key={s.title}>
              <legend>{s.title}</legend>
              {s.fields.map((f) => {
                const v = getPath(cfg, f.path);
                return (
                  <label class={`field ${f.kind === 'check' ? 'field-check' : ''}`} key={f.path} title={f.help}>
                    <span>
                      {f.label}
                      {f.unit && <em> ({f.unit})</em>}
                    </span>
                    {f.kind === 'select' ? (
                      <select
                        value={String(v)}
                        onChange={(e) => {
                          const raw = (e.target as HTMLSelectElement).value;
                          setCfg(setPath(cfg, f.path, typeof v === 'number' ? Number(raw) : raw));
                        }}
                      >
                        {f.options!.map(([val, lab]) => (
                          <option value={String(val)} key={String(val)}>
                            {lab}
                          </option>
                        ))}
                      </select>
                    ) : f.kind === 'check' ? (
                      <input type="checkbox" checked={!!v} onChange={(e) => onChange(f, (e.target as HTMLInputElement).checked)} />
                    ) : f.kind === 'text' ? (
                      <input type="text" value={String(v)} onChange={(e) => onChange(f, (e.target as HTMLInputElement).value)} />
                    ) : (
                      <input type="number" step={f.step ?? 0.1} min={f.min} max={f.max} value={Number(v)} onChange={(e) => onChange(f, (e.target as HTMLInputElement).value)} />
                    )}
                    {f.help && <small>{f.help}</small>}
                  </label>
                );
              })}
            </fieldset>
          ))}
          <fieldset>
            <legend>Pantalla</legend>
            <label class="field">
              <span>Escala de pantalla (para que la vista previa mida lo real)</span>
              <input type="range" min={0.7} max={1.5} step={0.01} value={screenScale} onInput={(e) => setScreenScale(Number((e.target as HTMLInputElement).value))} />
              <small>{Math.round(screenScale * 100)} % — ajuste hasta que esta barra mida 100 mm con una regla:</small>
            </label>
            <div class="ruler-100" />
          </fieldset>
        </div>
        <div class="modal-foot">
          <button
            class="btn btn-danger"
            type="button"
            onClick={() => {
              if (confirm('¿Restablecer todos los ajustes de etiqueta a los valores originales?')) setCfg(structuredClone(FORMAT_DEFAULTS[cfg.format]));
            }}
          >
            Restablecer valores
          </button>
          <button class="btn btn-primary" type="button" onClick={onClose}>
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
