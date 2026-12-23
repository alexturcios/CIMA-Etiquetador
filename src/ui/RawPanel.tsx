import { useEffect, useState } from 'preact/hooks';
import type { LabelConfig } from '../config';
import {
  chooseSerialPort,
  currentSerialPort,
  helperStatus,
  serialSupported,
  TRANSPORT_NAMES,
  transportFor,
  type HelperStatus,
  type TransportId,
} from '../drivers/transport';
import { UTILITY_LABELS, utilityCommand, type UtilityKind } from '../drivers/utility';

interface Props {
  lang: 'zpl' | 'tspl';
  cfg: LabelConfig;
  setCfg: (c: LabelConfig) => void;
  busy: boolean;
  /** Ejecuta una acción mostrando progreso/errores en el panel de impresión. */
  run: (label: string, fn: () => Promise<void>) => Promise<boolean>;
  onMessage: (text: string) => void;
}

type Raw = LabelConfig['raw'];

/** Opciones ZPL/TSPL: modo, oscuridad, y cómo enviar a la impresora (ayudante / puerto serie / descarga). */
export function RawPanel({ lang, cfg, setCfg, busy, run, onMessage }: Props) {
  const raw = cfg.raw;
  const setRaw = (patch: Partial<Raw>) => setCfg({ ...cfg, raw: { ...raw, ...patch } });
  const [status, setStatus] = useState<HelperStatus | null | 'checking'>('checking');
  const [port, setPort] = useState<string | null>(null);

  const check = async () => {
    setStatus('checking');
    const s = await helperStatus(raw.helperUrl);
    setStatus(s);
    // elegir automáticamente una impresora de etiquetas si aún no hay una
    if (s && !raw.printerName) {
      const guess = s.printers.find((p) => /rongta|rp310|label|etiqueta|tsc|zebra|xprinter|gprinter/i.test(p));
      if (guess) setRaw({ printerName: guess });
    }
  };

  useEffect(() => {
    if (raw.transport === 'helper') void check();
    if (raw.transport === 'serial') void currentSerialPort().then(setPort);
  }, [raw.transport, raw.helperUrl]);

  const sendUtility = (k: UtilityKind) =>
    run(UTILITY_LABELS[k], async () => {
      const msg = await transportFor(cfg).send(utilityCommand(lang, k, cfg), `${k}.${lang === 'zpl' ? 'zpl' : 'prn'}`);
      onMessage(`${UTILITY_LABELS[k]}: ${msg}`);
    });

  const rot90 = cfg.rotation === 90 || cfg.rotation === 270;
  const helperBase = import.meta.env.BASE_URL + 'ayudante/';

  return (
    <div class="raw-panel">
      <div class="raw-opts">
        <label class="field">
          <span>Enviar a la impresora</span>
          <select value={raw.transport} onChange={(e) => setRaw({ transport: (e.target as HTMLSelectElement).value as TransportId })}>
            <option value="helper">{TRANSPORT_NAMES.helper}</option>
            <option value="serial" disabled={!serialSupported()}>
              {TRANSPORT_NAMES.serial}
              {serialSupported() ? '' : ' — no disponible en este navegador'}
            </option>
            <option value="download">{TRANSPORT_NAMES.download}</option>
          </select>
        </label>
        <label class="field">
          <span>Modo</span>
          <select value={raw.mode} onChange={(e) => setRaw({ mode: (e.target as HTMLSelectElement).value as Raw['mode'] })}>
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
        <label class="field field-check">
          <span>Cortar después de cada etiqueta (sólo si la impresora tiene cortador)</span>
          <input type="checkbox" checked={raw.cutter} onChange={(e) => setRaw({ cutter: (e.target as HTMLInputElement).checked })} />
        </label>
        {lang === 'tspl' && (
          <label class="field field-check">
            <span>Invertir imagen (si sale en negativo)</span>
            <input type="checkbox" checked={raw.tsplInvert} onChange={(e) => setRaw({ tsplInvert: (e.target as HTMLInputElement).checked })} />
          </label>
        )}
      </div>

      {raw.transport === 'helper' && (
        <div class="helper-box">
          <div class="helper-status">
            {status === 'checking' ? (
              <span class="badge">Buscando ayudante…</span>
            ) : status ? (
              <span class="badge ok">● Ayudante conectado (v{status.version})</span>
            ) : (
              <span class="badge bad">● Ayudante no encontrado</span>
            )}
            <button class="btn btn-small" type="button" onClick={check}>
              Comprobar
            </button>
          </div>
          {status && status !== 'checking' ? (
            <div class="raw-opts">
              <label class="field">
                <span>Impresora de Windows</span>
                <select value={raw.printerName} onChange={(e) => setRaw({ printerName: (e.target as HTMLSelectElement).value })}>
                  <option value="">— elegir —</option>
                  {status.printers.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label class="field">
                <span>o impresora de red (IP)</span>
                <input placeholder="192.168.1.50" value={raw.netHost} onChange={(e) => setRaw({ netHost: (e.target as HTMLInputElement).value.trim() })} />
              </label>
            </div>
          ) : (
            status === null && (
              <div class="alert alert-info small">
                <b>Para enviar directo a la impresora</b> se usa un pequeño programa en esta computadora:
                <ol>
                  <li>
                    Descargue <a href={helperBase + 'Iniciar-Ayudante.bat'} download>Iniciar-Ayudante.bat</a> y{' '}
                    <a href={helperBase + 'ayudante-impresora.ps1'} download>ayudante-impresora.ps1</a> en la <b>misma carpeta</b>.
                  </li>
                  <li>
                    Haga doble clic en <b>Iniciar-Ayudante.bat</b> (si Windows avisa, “Más información” → “Ejecutar de todas formas”) y deje la
                    ventana abierta.
                  </li>
                  <li>
                    Pulse <b>Comprobar</b>. Si el navegador pregunta por acceso a la red local, elija <b>Permitir</b>.
                  </li>
                </ol>
              </div>
            )
          )}
        </div>
      )}

      {raw.transport === 'serial' && (
        <div class="helper-box">
          <div class="helper-status">
            <span class={`badge ${port ? 'ok' : ''}`}>{port ? `● ${port}` : 'Sin puerto elegido'}</span>
            <button
              class="btn btn-small"
              type="button"
              onClick={async () => {
                try {
                  setPort(await chooseSerialPort());
                } catch {
                  /* el usuario canceló */
                }
              }}
            >
              Elegir puerto…
            </button>
            <label class="field-inline">
              Velocidad
              <select value={raw.serialBaud} onChange={(e) => setRaw({ serialBaud: Number((e.target as HTMLSelectElement).value) })}>
                {[9600, 19200, 38400, 57600, 115200].map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {raw.transport !== 'download' && (
        <div class="utility-row">
          <span class="muted small">Herramientas:</span>
          {(Object.keys(UTILITY_LABELS) as UtilityKind[]).map((k) => (
            <button key={k} class="btn btn-small" type="button" disabled={busy} onClick={() => sendUtility(k)}>
              {UTILITY_LABELS[k]}
            </button>
          ))}
        </div>
      )}

      <p class="muted small">
        Tamaño enviado: {rot90 ? `${cfg.heightMm} × ${cfg.widthMm}` : `${cfg.widthMm} × ${cfg.heightMm}`} mm (rotación {cfg.rotation}°).{' '}
        {!rot90 && `Las etiquetas salen una sobre otra con el lado de ${cfg.widthMm} mm a lo ancho del cabezal. Separación: ${cfg.gapMm} mm.`}
        {mode(raw.mode, rot90)}
      </p>
    </div>
  );
}

function mode(m: Raw['mode'], rot90: boolean) {
  return m === 'nativo' && rot90 ? ' Con rotación 90°/270° se usa automáticamente el modo imagen.' : '';
}
