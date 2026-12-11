import { useMemo, useState } from 'preact/hooks';
import {
  cellText,
  colLetter,
  detectColumns,
  FIELD_LABELS,
  headersOf,
  REQUIRED_FIELDS,
  type FieldKey,
  type Mapping as Map,
  type SheetTable,
} from '../lib/parse';

interface Props {
  tables: SheetTable[];
  sheet: number;
  headerRow: number;
  mapping: Map;
  reasons: string[];
  onSheet: (i: number) => void;
  onApply: (headerRow: number, mapping: Map) => void;
  onCancel: () => void;
}

const FIELDS: FieldKey[] = ['name', 'price', 'code', 'qty', 'unit'];

export function Mapping({ tables, sheet, headerRow: hr0, mapping: m0, reasons, onSheet, onApply, onCancel }: Props) {
  const table = tables[sheet];
  const [headerRow, setHeaderRow] = useState(hr0);
  const [mapping, setMapping] = useState<Map>(m0);
  const headers = useMemo(() => headersOf(table, headerRow), [table, headerRow]);
  const sample = table.rows.slice(headerRow + 1, headerRow + 6);
  const missing = REQUIRED_FIELDS.filter((f) => mapping[f] < 0);

  const changeHeaderRow = (r: number) => {
    const row = Math.max(0, Math.min(table.rows.length - 1, r));
    setHeaderRow(row);
    setMapping(detectColumns(table, row).mapping);
  };

  return (
    <section class="step-panel">
      <h2>Confirme las columnas</h2>
      {reasons.length > 0 && (
        <div class="alert alert-warn">
          {reasons.map((r) => (
            <div key={r}>{r}</div>
          ))}
        </div>
      )}
      <div class="map-top">
        {tables.length > 1 && (
          <label class="field">
            <span>Hoja</span>
            <select value={sheet} onChange={(e) => onSheet(Number((e.target as HTMLSelectElement).value))}>
              {tables.map((t, i) => (
                <option value={i} key={t.name}>
                  {t.name} ({t.rows.length} filas)
                </option>
              ))}
            </select>
          </label>
        )}
        <label class="field">
          <span>Fila de títulos</span>
          <input type="number" min={1} value={headerRow + 1} onChange={(e) => changeHeaderRow(Number((e.target as HTMLInputElement).value) - 1)} />
        </label>
      </div>
      <div class="map-grid">
        {FIELDS.map((f) => (
          <label class="field" key={f}>
            <span>
              {FIELD_LABELS[f]}
              {REQUIRED_FIELDS.includes(f) && <b class="req"> *</b>}
            </span>
            <select
              value={mapping[f]}
              class={REQUIRED_FIELDS.includes(f) && mapping[f] < 0 ? 'invalid' : ''}
              onChange={(e) => setMapping({ ...mapping, [f]: Number((e.target as HTMLSelectElement).value) })}
            >
              <option value={-1}>— ninguna —</option>
              {headers.map((h, i) => (
                <option value={i} key={i}>
                  {colLetter(i)}: {h}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <h3>Vista previa</h3>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>Fila</th>
              {FIELDS.filter((f) => mapping[f] >= 0).map((f) => (
                <th key={f}>{FIELD_LABELS[f].replace(' (opcional)', '')}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sample.map((row, i) => (
              <tr key={i}>
                <td>{headerRow + 2 + i}</td>
                {FIELDS.filter((f) => mapping[f] >= 0).map((f) => (
                  <td key={f}>{cellText(row[mapping[f]])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div class="actions">
        <button class="btn" type="button" onClick={onCancel}>
          ← Otro archivo
        </button>
        <button class="btn btn-primary btn-xl" type="button" disabled={missing.length > 0} onClick={() => onApply(headerRow, mapping)}>
          Continuar →
        </button>
      </div>
      {missing.length > 0 && <p class="muted">Falta elegir: {missing.map((f) => FIELD_LABELS[f]).join(', ')}.</p>}
    </section>
  );
}
