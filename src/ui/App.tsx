import { useEffect, useMemo, useState } from 'preact/hooks';
import { FORMAT_DEFAULTS, mergeConfig, type LabelConfig, type LabelFormat } from '../config';
import type { DriverId } from '../drivers';
import { setSimulatorView } from '../drivers/simulator';
import { buildFixtureXlsx } from '../lib/fixtureBook';
import { defaultSelection, expandJobs, toLabelData, type LabelJob, type Selection } from '../lib/labels';
import {
  buildRawProducts,
  detectColumns,
  FIELD_LABELS,
  headerSignature,
  headersOf,
  readWorkbook,
  REQUIRED_FIELDS,
  type FieldKey,
  type Mapping as ColMap,
  type RawProduct,
  type SheetTable,
} from '../lib/parse';
import type { LabelData } from '../lib/render';
import { load, save } from '../lib/storage';
import { summarize, validateAll, type ProductEdit } from '../lib/validate';
import { Mapping } from './Mapping';
import { PrintStep } from './PrintStep';
import { SheetPrintStep } from './SheetPrintStep';
import { Review } from './Review';
import { Settings } from './Settings';
import { Simulator } from './Simulator';
import { Upload } from './Upload';

type Step = 'upload' | 'mapping' | 'review' | 'print';

interface Loaded {
  fileName: string;
  tables: SheetTable[];
  sheet: number;
  headerRow: number;
  mapping: ColMap;
  reasons: string[];
}

interface SavedMapping {
  sig: string;
  headerRow: number;
  mapping: ColMap;
}

const SAMPLE_LABEL: LabelData = {
  name: 'ACEITE OLITALIA DE OLIVA EXTRA VIRGEN 1LT',
  price: 380,
  unit: '',
  barcode: { symbology: 'ean13', code: '8007150902781' },
};

export function App() {
  const [format, setFormatState] = useState<LabelFormat>(() => load('formato', 'rollo'));
  const loadCfg = (f: LabelFormat) => mergeConfig(FORMAT_DEFAULTS[f], load(`config-${f}`, null));
  const [cfg, setCfgState] = useState<LabelConfig>(() => loadCfg(load('formato', 'rollo')));
  const [driverId, setDriverIdState] = useState<DriverId>(() => load('driver', 'tspl'));
  const setDriverId = (d: DriverId) => {
    setDriverIdState(d);
    save('driver', d);
  };
  const setFormat = (f: LabelFormat) => {
    setFormatState(f);
    save('formato', f);
    setCfgState(loadCfg(f));
  };
  const [screenScale, setScreenScale] = useState<number>(() => load('escalaPantalla', 1));
  const [allowErrors, setAllowErrorsState] = useState<boolean>(() => load('permitirErrores', false));
  const setAllowErrors = (v: boolean) => {
    setAllowErrorsState(v);
    save('permitirErrores', v);
  };
  const [step, setStep] = useState<Step>('upload');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [raws, setRaws] = useState<RawProduct[]>([]);
  const [edits, setEdits] = useState<Record<string, ProductEdit>>({});
  const [sel, setSel] = useState<Record<string, Selection>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [sim, setSim] = useState<{ labels: LabelJob[]; cfg: LabelConfig } | null>(null);

  const setCfg = (c: LabelConfig) => {
    setCfgState(c);
    save(`config-${c.format}`, c);
  };

  useEffect(() => {
    document.documentElement.style.setProperty('--screen-scale', String(screenScale));
    save('escalaPantalla', screenScale);
  }, [screenScale]);

  useEffect(() => {
    setSimulatorView((labels, c) => setSim({ labels, cfg: c }));
    return () => setSimulatorView(null);
  }, []);

  const products = useMemo(() => validateAll(raws, edits, cfg.prefix2), [raws, edits, cfg.prefix2]);
  const summary = useMemo(() => summarize(products), [products]);
  const jobs = useMemo(() => expandJobs(products, sel, allowErrors), [products, sel, allowErrors]);
  const signature = useMemo(() => {
    // hash corto (djb2) de productos + cantidades → recordar el avance de impresión
    let h = 5381;
    const s = jobs.map((j) => j.productId).join(',') + (loaded?.fileName ?? '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }, [jobs, loaded?.fileName]);

  // ---------------------------------------------------------------- carga

  function applyMapping(l: Loaded, headerRow: number, mapping: ColMap) {
    const table = l.tables[l.sheet];
    const r = buildRawProducts(table, { headerRow, mapping });
    save('mapeo', { sig: headerSignature(headersOf(table, headerRow)), headerRow, mapping } satisfies SavedMapping);
    setLoaded({ ...l, headerRow, mapping });
    setRaws(r);
    setEdits({});
    const ps = validateAll(r, {}, cfg.prefix2);
    setSel(Object.fromEntries(ps.map((p) => [p.id, defaultSelection(p)])));
    setStep('review');
    if (r.length === 0) setError('No se encontraron filas de productos debajo de los títulos.');
  }

  function openTables(fileName: string, tables: SheetTable[], sheet?: number) {
    if (!tables.length) throw new Error('El archivo no tiene datos.');
    const idx = sheet ?? tables.reduce((best, t, i) => (t.rows.length > tables[best].rows.length ? i : best), 0);
    const table = tables[idx];
    const det = detectColumns(table);
    const l: Loaded = { fileName, tables, sheet: idx, headerRow: det.headerRow, mapping: det.mapping, reasons: det.reasons };
    // ¿Mismo formato que la última vez? → usar el mapeo guardado sin preguntar
    const saved = load<SavedMapping | null>('mapeo', null);
    if (saved && saved.sig === headerSignature(headersOf(table, saved.headerRow))) {
      const ok = REQUIRED_FIELDS.every((f) => saved.mapping[f] >= 0);
      if (ok) return applyMapping(l, saved.headerRow, saved.mapping);
    }
    if (det.uncertain) {
      setLoaded(l);
      setStep('mapping');
    } else applyMapping(l, det.headerRow, det.mapping);
  }

  async function onFile(file: File) {
    setError(null);
    setBusy(true);
    try {
      if (!/\.(xlsx|xlsm|xls|csv|txt|ods)$/i.test(file.name)) throw new Error('Formato no soportado. Use .xlsx, .xls o .csv.');
      const buf = await file.arrayBuffer();
      openTables(file.name, readWorkbook(buf, file.name));
    } catch (e) {
      console.error(e);
      setError(`No se pudo leer "${file.name}": ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  function onDemo() {
    setError(null);
    try {
      openTables('productos_prueba.xlsx (ejemplo)', readWorkbook(buildFixtureXlsx(), 'productos_prueba.xlsx'));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function reset() {
    setLoaded(null);
    setRaws([]);
    setEdits({});
    setSel({});
    setError(null);
    setStep('upload');
  }

  // ---------------------------------------------------------------- revisión

  const onSel = (ids: string[], patch: Partial<Selection>) => {
    setSel((s) => {
      const n = { ...s };
      for (const id of ids) n[id] = { ...(n[id] ?? { selected: false, qty: 1 }), ...patch };
      return n;
    });
  };

  const onEdit = (id: string, e: ProductEdit) => {
    const nextEdits = { ...edits, [id]: { ...edits[id], ...e } };
    setEdits(nextEdits);
    // Al corregir un error, seleccionar el producto automáticamente
    const p = validateAll(raws, nextEdits, cfg.prefix2).find((x) => x.id === id);
    if (p) onSel([id], { selected: (!p.hasError || allowErrors) && (sel[id]?.qty ?? 1) > 0 });
  };

  const mappingText = loaded
    ? (Object.keys(loaded.mapping) as FieldKey[])
        .filter((k) => loaded.mapping[k] >= 0)
        .map((k) => `${FIELD_LABELS[k].replace(/ \(.*\)/, '')}: “${headersOf(loaded.tables[loaded.sheet], loaded.headerRow)[loaded.mapping[k]]}”`)
        .join(' · ')
    : '';

  const sample = useMemo(() => {
    const p = products.find((x) => sel[x.id]?.selected && !x.hasError);
    return p ? toLabelData(p) : SAMPLE_LABEL;
  }, [products, sel]);

  const steps: { id: Step; n: number; label: string }[] = [
    { id: 'upload', n: 1, label: 'Cargar Excel' },
    { id: 'review', n: 2, label: 'Revisar' },
    { id: 'print', n: 3, label: 'Imprimir' },
  ];
  const stepIndex = step === 'mapping' ? 0 : steps.findIndex((s) => s.id === step);

  return (
    <div class="app">
      <header class="topbar">
        <div class="brand">
          <span class="logo" aria-hidden="true">🏷️</span> Etiquetas de precio
        </div>
        <ol class="steps">
          {steps.map((s, i) => (
            <li key={s.id} class={i === stepIndex ? 'current' : i < stepIndex ? 'done' : ''}>
              <span class="step-n">{i < stepIndex ? '✓' : s.n}</span> {s.label}
            </li>
          ))}
        </ol>
        <div class="format-switch" role="group" aria-label="Formato de etiqueta">
          <button type="button" class={format === 'rollo' ? 'active' : ''} onClick={() => setFormat('rollo')} title="Impresora térmica Rongta RP310">
            🧾 Rollo térmico
          </button>
          <button type="button" class={format === 'hoja' ? 'active' : ''} onClick={() => setFormat('hoja')} title="Hojas Avery 5160 en impresora de tinta">
            📄 Hojas Avery
          </button>
        </div>
        <button class="btn" type="button" onClick={() => setShowSettings(true)}>
          ⚙️ Ajustes
        </button>
      </header>

      <main>
        {step === 'upload' && <Upload onFile={onFile} onDemo={onDemo} busy={busy} error={error} />}
        {step === 'mapping' && loaded && (
          <Mapping
            key={loaded.sheet}
            tables={loaded.tables}
            sheet={loaded.sheet}
            headerRow={loaded.headerRow}
            mapping={loaded.mapping}
            reasons={loaded.reasons}
            onSheet={(i) => {
              const det = detectColumns(loaded.tables[i]);
              setLoaded({ ...loaded, sheet: i, headerRow: det.headerRow, mapping: det.mapping, reasons: det.reasons });
            }}
            onApply={(hr, m) => applyMapping(loaded, hr, m)}
            onCancel={reset}
          />
        )}
        {step === 'review' && loaded && (
          <>
            {error && <div class="alert alert-error">{error}</div>}
            <Review
              products={products}
              sel={sel}
              summary={summary}
              cfg={cfg}
              fileName={loaded.fileName}
              mappingText={mappingText}
              totalLabels={jobs.length}
              allowErrors={allowErrors}
              setAllowErrors={setAllowErrors}
              onSel={onSel}
              onEdit={onEdit}
              onRemap={() => setStep('mapping')}
              onBack={reset}
              onNext={() => setStep('print')}
            />
          </>
        )}
        {step === 'print' && format === 'rollo' && (
          <PrintStep
            key={signature}
            jobs={jobs}
            signature={signature}
            cfg={cfg}
            setCfg={setCfg}
            driverId={driverId}
            setDriverId={setDriverId}
            onBack={() => setStep('review')}
            onSettings={() => setShowSettings(true)}
          />
        )}
        {step === 'print' && format === 'hoja' && (
          <SheetPrintStep
            key={signature}
            jobs={jobs}
            signature={signature}
            cfg={cfg}
            setCfg={setCfg}
            onBack={() => setStep('review')}
            onSettings={() => setShowSettings(true)}
          />
        )}
      </main>

      {showSettings && (
        <Settings cfg={cfg} setCfg={setCfg} sample={sample} screenScale={screenScale} setScreenScale={setScreenScale} onClose={() => setShowSettings(false)} />
      )}
      {sim && <Simulator labels={sim.labels} cfg={sim.cfg} onClose={() => setSim(null)} />}
    </div>
  );
}
