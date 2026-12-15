import { useEffect, useState } from 'preact/hooks';
import type { LabelConfig } from '../config';
import { pdfSheets, printSheets, type SheetOptions } from '../drivers/sheet';
import type { LabelJob } from '../lib/labels';
import { capacity, perSheet, sheetWarnings } from '../lib/sheet';
import { load, save } from '../lib/storage';

interface Props {
  jobs: LabelJob[];
  signature: string;
  cfg: LabelConfig;
  setCfg: (c: LabelConfig) => void;
  onBack: () => void;
  onSettings: () => void;
}

type Output = 'print' | 'pdf';

export function SheetPrintStep({ jobs, signature, cfg, setCfg, onBack, onSettings }: Props) {
  const per = perSheet(cfg);
  const [output, setOutput] = useState<Output>(() => load('hoja:salida', 'print'));
  const [sheets, setSheets] = useState<number>(() => load('hoja:lote', 5));
  const [startPos, setStartPos] = useState<number>(() => load('hoja:inicio', 1));
  const [from, setFrom] = useState<number>(() => Math.min(jobs.length, load(`progreso:${signature}`, 1)) || 1);
  const [busy, setBusy] = useState(false);
  const [prep, setPrep] = useState<{ done: number; total: number } | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => save('hoja:salida', output), [output]);
  useEffect(() => save('hoja:lote', sheets), [sheets]);
  useEffect(() => save('hoja:inicio', startPos), [startPos]);

  const total = jobs.length;
  const finished = from > total;
  const start = Math.max(1, Math.min(total, from));
  const done = Math.max(0, start - 1);
  const size = capacity(sheets, startPos, per);
  const nextItems = finished ? [] : jobs.slice(start - 1, start - 1 + size);
  const nextEnd = start - 1 + nextItems.length;
  const sheetsNeeded = (n: number, s: number) => Math.ceil((n + s - 1) / per);
  const nextSheets = sheetsNeeded(nextItems.length, startPos);
  const remainingSheets = finished ? 0 : sheetsNeeded(total - done, startPos);
  const warnings = sheetWarnings(cfg);

  const setProgress = (n: number) => {
    setFrom(n);
    save(`progreso:${signature}`, n);
  };
  const setOffset = (k: 'offsetXmm' | 'offsetYmm', v: number) =>
    setCfg({ ...cfg, sheet: { ...cfg.sheet, [k]: Math.round(v * 100) / 100 } });

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(true);
    setMsg({ kind: 'info', text: `${label}…` });
    setPrep(null);
    try {
      await fn();
      return true;
    } catch (e) {
      console.error(e);
      setMsg({ kind: 'error', text: `No se pudo completar: ${(e as Error).message}` });
      return false;
    } finally {
      setBusy(false);
      setPrep(null);
    }
  }

  const send = (items: LabelJob[], opts: SheetOptions) =>
    (output === 'pdf' ? pdfSheets : printSheets)(items, cfg, { onProgress: (d, t) => setPrep({ done: d, total: t }), ...opts });

  const printTest = () =>
    run('Preparando hoja de prueba', async () => {
      const from0 = finished ? 0 : start - 1; // si ya terminó, la prueba usa las primeras etiquetas
      await send(jobs.slice(from0, from0 + per - (startPos - 1)), { start: startPos, test: true, fileBase: 'hoja_prueba' });
      setMsg({
        kind: 'ok',
        text: 'Hoja de prueba lista. Imprímala en papel normal, póngala sobre una hoja de etiquetas a contraluz y compare los contornos con las etiquetas.',
      });
    });

  const printBatch = async () => {
    if (!nextItems.length) return;
    const ok = await run(`Preparando etiquetas ${start}–${nextEnd}`, async () => {
      await send(nextItems, { start: startPos, fileBase: `hojas_${start}-${nextEnd}` });
    });
    if (ok) {
      setProgress(nextEnd + 1);
      // la siguiente hoja empieza en la posición que quedó libre (o en 1 si se llenó)
      const used = (startPos - 1 + nextItems.length) % per;
      setStartPos(used === 0 ? 1 : used + 1);
      setMsg({
        kind: 'ok',
        text:
          nextEnd >= total
            ? `¡Listo! Se enviaron las ${total} etiquetas.`
            : `Etiquetas ${start}–${nextEnd} enviadas (${nextSheets} hoja${nextSheets === 1 ? '' : 's'}). Si algo salió mal, cambie “Empezar desde” y repita.`,
      });
    }
  };

  return (
    <section class="step-panel">
      <h2>
        Imprimir {total} etiqueta{total === 1 ? '' : 's'} en hojas {cfg.sheet.name}
      </h2>
      <p class="muted">
        {per} etiquetas de {fmtIn(cfg.widthMm)} × {fmtIn(cfg.heightMm)} ({cfg.widthMm} × {cfg.heightMm} mm) por hoja tamaño Carta · se necesitan{' '}
        <b>{remainingSheets}</b> hoja{remainingSheets === 1 ? '' : 's'}.
      </p>
      {warnings.map((w) => (
        <div class="alert alert-error" key={w}>
          {w}
        </div>
      ))}

      <div class="drivers drivers-2">
        <button type="button" class={`driver ${output === 'print' ? 'active' : ''}`} onClick={() => setOutput('print')}>
          <span class="driver-icon">🖨️</span>
          <span class="driver-name">Imprimir</span>
          <span class="driver-desc">Abre el diálogo de impresión del navegador (Chrome o Edge).</span>
        </button>
        <button type="button" class={`driver ${output === 'pdf' ? 'active' : ''}`} onClick={() => setOutput('pdf')}>
          <span class="driver-icon">📄</span>
          <span class="driver-name">Descargar PDF</span>
          <span class="driver-desc">PDF tamaño Carta. Imprímalo con “Tamaño real” / 100 %.</span>
        </button>
      </div>

      <div class="sheet-row">
        <div>
          <div class="field-title">Primera etiqueta libre en la hoja</div>
          <p class="muted small">Para aprovechar una hoja a medio usar, toque la primera etiqueta que todavía está disponible.</p>
          <div class="sheet-map" style={{ gridTemplateColumns: `repeat(${cfg.sheet.cols}, 1fr)` }}>
            {Array.from({ length: per }, (_, i) => i + 1).map((n) => (
              <button
                type="button"
                key={n}
                class={`sheet-cell ${n < startPos ? 'used' : n === startPos ? 'first' : ''}`}
                title={n < startPos ? 'Usada' : `Empezar en la etiqueta ${n}`}
                onClick={() => setStartPos(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div class="sheet-side">
          <div class="field-title">Corrección de la impresora</div>
          <p class="muted small">
            Si al comparar la hoja de prueba los contornos quedan corridos, corrija aquí. Positivo = hacia la derecha / hacia abajo.
          </p>
          <OffsetInput label="Horizontal" value={cfg.sheet.offsetXmm} onChange={(v) => setOffset('offsetXmm', v)} />
          <OffsetInput label="Vertical" value={cfg.sheet.offsetYmm} onChange={(v) => setOffset('offsetYmm', v)} />
          <button class="btn btn-link" type="button" onClick={onSettings}>
            Más ajustes (diseño, tamaño de letra, plantilla)…
          </button>
        </div>
      </div>

      <div class="print-box">
        <div class="progress-line">
          <div class="progress">
            <div class="progress-bar" style={{ width: `${total ? (Math.min(done, total) / total) * 100 : 0}%` }} />
          </div>
          <span>
            {Math.min(done, total)} de {total} enviadas
          </span>
        </div>
        <div class="batch-opts">
          <label class="field">
            <span>Hojas por lote</span>
            <input type="number" min={1} max={100} value={sheets} onChange={(e) => setSheets(Math.max(1, Number((e.target as HTMLInputElement).value) || 1))} />
          </label>
          <label class="field">
            <span>Empezar desde etiqueta Nº</span>
            <input type="number" min={1} max={total} value={Math.min(from, total)} onChange={(e) => setProgress(Math.max(1, Math.min(total, Number((e.target as HTMLInputElement).value) || 1)))} />
          </label>
          {done > 0 && (
            <button class="btn btn-link" type="button" onClick={() => setProgress(1)}>
              Volver a empezar desde 1
            </button>
          )}
        </div>

        <div class="print-actions">
          <button class="btn btn-xl" type="button" disabled={busy || total === 0} onClick={printTest}>
            🧪 Hoja de prueba (papel normal)
          </button>
          {!finished && nextItems.length ? (
            <button class="btn btn-primary btn-xl" type="button" disabled={busy} onClick={printBatch}>
              {output === 'pdf' ? '📄 Generar PDF' : '🖨️ Imprimir'} etiquetas {start}–{nextEnd}
              <small class="btn-sub">
                {nextSheets} hoja{nextSheets === 1 ? '' : 's'}
                {remainingSheets > nextSheets ? ` · quedan ${remainingSheets} en total` : ''}
              </small>
            </button>
          ) : (
            <button class="btn btn-primary btn-xl" type="button" onClick={() => setProgress(1)}>
              ✔ Terminado — imprimir otra vez
            </button>
          )}
        </div>
        {prep && prep.total > 1 && (
          <div class="muted small">
            Preparando {prep.done} / {prep.total}…
          </div>
        )}
        {msg && <div class={`alert alert-${msg.kind === 'ok' ? 'ok' : msg.kind === 'error' ? 'error' : 'info'}`}>{msg.text}</div>}
      </div>

      <details class="calib" open>
        <summary>✅ Cómo imprimir al tamaño exacto (Epson L4360)</summary>
        <ol>
          <li>
            Primero imprima la <b>hoja de prueba en papel normal</b>. Mida la regla: debe dar <b>100 mm</b>. Si no, la impresora está escalando (revise el
            paso 3).
          </li>
          <li>Ponga la hoja de prueba sobre una hoja de etiquetas a contraluz (ventana). Los contornos deben caer sobre las etiquetas; si no, corrija arriba.</li>
          <li>
            {output === 'pdf' ? (
              <>
                Abra el PDF y en el diálogo de impresión elija <b>Tamaño real</b> (Adobe) o <b>Escala 100 %</b> — nunca “Ajustar”.
              </>
            ) : (
              <>
                En el diálogo del navegador: Destino <b>EPSON L4360</b>, Papel <b>Carta</b>, Márgenes <b>Ninguno</b>, Escala <b>Predeterminada / 100</b>, sin
                encabezados ni pies de página.
              </>
            )}{' '}
            En <i>Más opciones de configuración → Preferencias</i> de Epson: Tamaño <b>Carta</b>, Tipo <b>Papel normal</b>, sin “Reducir/Ampliar” ni “Sin
            márgenes”.
          </li>
          <li>Cargue las hojas de etiquetas con la cara de las etiquetas hacia arriba en la bandeja trasera, de pocas en pocas, bien alineadas con la guía.</li>
        </ol>
      </details>

      <div class="actions">
        <button class="btn" type="button" onClick={onBack}>
          ← Volver a revisar
        </button>
      </div>
    </section>
  );
}

function OffsetInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div class="offset-input">
      <span>{label}</span>
      <button class="btn btn-small" type="button" onClick={() => onChange(value - 0.25)}>
        −
      </button>
      <input type="number" step={0.25} value={value} onChange={(e) => onChange(Number((e.target as HTMLInputElement).value) || 0)} />
      <span class="muted">mm</span>
      <button class="btn btn-small" type="button" onClick={() => onChange(value + 0.25)}>
        +
      </button>
    </div>
  );
}

function fmtIn(mm: number) {
  const inches = mm / 25.4;
  const whole = Math.floor(inches + 1e-6);
  const eighths = Math.round((inches - whole) * 8);
  const frac = eighths ? ['', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'][eighths] : '';
  return `${whole ? whole : ''}${whole && frac ? '-' : ''}${frac}"`;
}
