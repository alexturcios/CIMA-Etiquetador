import { useRef, useState } from 'preact/hooks';

interface Props {
  onFile: (file: File) => void;
  onDemo: () => void;
  busy: boolean;
  error: string | null;
}

const ACCEPT = '.xlsx,.xls,.csv,.xlsm,.ods,.txt';

export function Upload({ onFile, onDemo, busy, error }: Props) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pick = (files: FileList | null | undefined) => {
    const f = files?.[0];
    if (f) onFile(f);
  };

  return (
    <section class="step-panel">
      <div
        class={`dropzone ${over ? 'over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          pick(e.dataTransfer?.files);
        }}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      >
        <div class="dz-icon" aria-hidden="true">📄</div>
        <div class="dz-title">{busy ? 'Leyendo archivo…' : 'Arrastre aquí el archivo de Excel'}</div>
        <div class="dz-sub">o haga clic para buscarlo · .xlsx, .xls o .csv</div>
        <button class="btn btn-primary btn-xl" type="button" disabled={busy}>
          Elegir archivo
        </button>
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => pick((e.target as HTMLInputElement).files)} />
      </div>
      {error && <div class="alert alert-error">{error}</div>}
      <div class="upload-help">
        <p>
          El archivo debe tener una fila de títulos con columnas para <b>nombre</b> (Nombre / Descripción / Producto),{' '}
          <b>precio</b> (Precio / PVP) y <b>código de barras</b> (EAN / Código / Código de barras). Opcional: <b>Cantidad</b>{' '}
          (etiquetas por producto) y <b>Unidad</b> (LB, KG).
        </p>
        <button class="btn btn-link" type="button" onClick={onDemo}>
          Probar con datos de ejemplo
        </button>
      </div>
    </section>
  );
}
