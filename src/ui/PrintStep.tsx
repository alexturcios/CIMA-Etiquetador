import { useEffect, useState } from 'preact/hooks';
import type { LabelConfig } from '../config';
import { DRIVER_ORDER, DRIVERS, type DriverId } from '../drivers';
import { TRANSPORTS } from '../drivers/transport';
import { calibrationPdf, PAPER, printCalibrationSheet, type Paper } from '../lib/calibration';
import { batches, type LabelJob } from '../lib/labels';
import { load, save } from '../lib/storage';

interface Props {
  jobs: LabelJob[];
  /** Identifica este trabajo (productos + cantidades) para recordar por dónde se quedó. */
  signature: string;
  cfg: LabelConfig;
  setCfg: (c: LabelConfig) => void;
  driverId: DriverId;
  setDriverId: (d: DriverId) => void;
  onBack: () => void;
  onSettings: () => void;
}

const ICONS: Record<DriverId, string> = { browser: '🖨️', pdf: '📄', simulator: '🔍', zpl: 'Z', tspl: 'T' };

export function PrintStep({ jobs, signature, cfg, setCfg, driverId, setDriverId, onBack, onSettings }: Props) {
  const [batchSize, setBatchSize] = useState<number>(() => load('lote', 50));
  const [from, setFrom] = useState<number>(() => Math.min(jobs.length, load(`progreso:${signature}`, 1)) || 1);
  const [busy, setBusy] = useState(false);
  const [prep, setPrep] = useState<{ done: number; total: number } | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error' | 'info'; text: string } | null>(null);
  const [paper, setPaper] = useState<Paper>(() => load('papel', 'carta'));
  const driver = DRIVERS[driverId];
  const tracksProgress = driverId !== 'simulator';

  useEffect(() => save('lote', batchSize), [batchSize]);
  useEffect(() => save('papel', paper), [paper]);

  const total = jobs.length;
  const start = Math.max(1, Math.min(total, from));
  const done = Math.max(0, start - 1);
  const all = batches(jobs, batchSize, start);
  const next = all[0];
  const finished = from > total;

  const setProgress = (n: number) => {
    setFrom(n);
    save(`progreso:${signature}`, n);
  };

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

  const printTest = () =>
    run('Preparando etiqueta de prueba', async () => {
      await driver.render([jobs[start - 1] ?? jobs[0]], cfg, { onProgress: (d, t) => setPrep({ done: d, total: t }), fileBase: 'prueba' });
      setMsg({ kind: 'ok', text: 'Etiqueta de prueba enviada. Revise que quede centrada y escanee el código de barras.' });
    });

  const printBatch = async () => {
    if (!next) return;
    const ok = await run(`Preparando etiquetas ${next.start}–${next.end}`, async () => {
      await driver.render(next.items, cfg, {
        onProgress: (d, t) => setPrep({ done: d, total: t }),
        fileBase: `etiquetas_${next.start}-${next.end}`,
      });
    });
    if (ok) {
      if (tracksProgress) {
        setProgress(next.end + 1);
        setMsg({
          kind: 'ok',
          text:
            next.end >= total
              ? `¡Listo! Se enviaron las ${total} etiquetas.`
              : `Lote ${next.start}–${next.end} enviado. Si algo salió mal, cambie “Empezar desde” y repita.`,
        });
      } else setMsg({ kind: 'ok', text: `Simulación de ${next.start}–${next.end} abierta.` });
    }
  };

  const raw = cfg.raw;
  const setRaw = (patch: Partial<LabelConfig['raw']>) => setCfg({ ...cfg, raw: { ...raw, ...patch } });

  return (
    <section class="step-panel">
      <h2>Imprimir {total} etiqueta{total === 1 ? '' : 's'}</h2>

      <div class="drivers">
        {DRIVER_ORDER.map((id) => (
          <button type="button" key={id} class={`driver ${id === driverId ? 'active' : ''}`} onClick={() => setDriverId(id)}>
            <span class="driver-icon">{ICONS[id]}</span>
            <span class="driver-name">{DRIVERS[id].name}</span>
            <span class="driver-desc">{DRIVERS[id].description}</span>
          </button>
        ))}
      </div>

      {(driverId === 'zpl' || driverId === 'tspl') && (
        <div class="raw-opts">
          <label class="field">
            <span>Modo</span>
            <select value={raw.mode} onChange={(e) => setRaw({ mode: (e.target as HTMLSelectElement).value as 'bitmap' | 'nativo' })}>
              <option value="bitmap">Imagen completa (idéntico al simulador)</option>
              <option value="nativo">Comandos nativos (texto + código de la impresora)</option>
            </select>
          </label>
          <label class="field">
            <span>Oscuridad</span>
            <input type="number" min={0} max={30} value={raw.darkness} onChange={(e) => setRaw({ darkness: Number((e.target as HTMLInputElement).value) })} />
          </label>
          <label class="field">
            <span>Velocidad (pulg/s)</span>
            <input type="number" min={1} max={8} value={raw.speed} onChange={(e) => setRaw({ speed: Number((e.target as HTMLInputElement).value) })} />
          </label>
          <label class="field">
            <span>Tipo</span>
            <select value={raw.media} onChange={(e) => setRaw({ media: (e.target as HTMLSelectElement).value as LabelConfig['raw']['media'] })}>
              <option value="termica_directa">Térmica directa (sin cinta)</option>
              <option value="transferencia">Transferencia térmica (con cinta)</option>
            </select>
          </label>
          <label class="field">
            <span>Enviar por</span>
            <select value="download">
              {TRANSPORTS.map((t) => (
                <option key={t.id} value={t.id} disabled={!t.available()}>
                  {t.name}
                  {t.available() ? '' : ' — pendiente'}
                </option>
              ))}
            </select>
          </label>
          {raw.mode === 'nativo' && (cfg.rotation === 90 || cfg.rotation === 270) && (
            <p class="muted small">Con rotación 90°/270° se usa automáticamente el modo imagen.</p>
          )}
        </div>
      )}

      <div class="print-box">
        <div class="progress-line">
          <div class="progress">
            <div class="progress-bar" style={{ width: `${total ? (Math.min(done, total) / total) * 100 : 0}%` }} />
          </div>
          <span>
            {tracksProgress ? `${Math.min(done, total)} de ${total} enviadas` : `${total} etiquetas`}
          </span>
        </div>
        <div class="batch-opts">
          <label class="field">
            <span>Etiquetas por lote</span>
            <input type="number" min={1} max={1000} value={batchSize} onChange={(e) => setBatchSize(Math.max(1, Number((e.target as HTMLInputElement).value) || 50))} />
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
            🧪 Imprimir etiqueta de prueba
          </button>
          {!finished && next ? (
            <button class="btn btn-primary btn-xl" type="button" disabled={busy} onClick={printBatch}>
              {ICONS[driverId]} {driverId === 'simulator' ? 'Simular' : driverId === 'browser' ? 'Imprimir' : 'Generar'} etiquetas {next.start}–{next.end}
              {all.length > 1 && <small class="btn-sub">quedan {all.length} lotes</small>}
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
        {driverId === 'browser' && (
          <p class="muted small">
            En el diálogo: elija la impresora de etiquetas, tamaño de papel <b>80 × 30 mm</b>, márgenes <b>Ninguno</b>, escala <b>100 %</b> (no
            “Ajustar”). Rotación actual: {cfg.rotation}°.{' '}
            <button class="btn btn-link" type="button" onClick={onSettings}>
              Ajustes
            </button>
          </p>
        )}
      </div>

      <details class="calib">
        <summary>📏 Hoja de calibración (impresora de oficina, sin rollo)</summary>
        <p>
          Imprime etiquetas de {cfg.widthMm}×{cfg.heightMm} mm a escala real sobre una hoja normal, con marcas de corte y una regla de 100 mm.
          Sirve para comprobar el tamaño, la legibilidad y que el lector escanee el código.
        </p>
        <div class="batch-opts">
          <label class="field">
            <span>Papel</span>
            <select value={paper} onChange={(e) => setPaper((e.target as HTMLSelectElement).value as Paper)}>
              {(Object.keys(PAPER) as Paper[]).map((k) => (
                <option value={k} key={k}>
                  {PAPER[k].name}
                </option>
              ))}
            </select>
          </label>
          <button class="btn" type="button" disabled={busy || !total} onClick={() => run('Preparando hoja', () => printCalibrationSheet(jobs.slice(start - 1), cfg, paper))}>
            🖨️ Imprimir hoja
          </button>
          <button class="btn" type="button" disabled={busy || !total} onClick={() => run('Generando PDF', () => calibrationPdf(jobs.slice(start - 1), cfg, paper))}>
            📄 Descargar PDF de la hoja
          </button>
        </div>
      </details>

      <div class="actions">
        <button class="btn" type="button" onClick={onBack}>
          ← Volver a revisar
        </button>
      </div>
    </section>
  );
}
