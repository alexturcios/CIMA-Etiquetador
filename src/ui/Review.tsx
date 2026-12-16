import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { LabelConfig } from '../config';
import { toLabelData, type Selection } from '../lib/labels';
import { formatPrice } from '../lib/price';
import type { Product, ProductEdit, ValidationSummary } from '../lib/validate';
import { LabelPreview } from './LabelPreview';

type Filter = 'todos' | 'errores' | 'advertencias' | 'seleccionados';

interface Props {
  products: Product[];
  sel: Record<string, Selection>;
  summary: ValidationSummary;
  cfg: LabelConfig;
  fileName: string;
  mappingText: string;
  totalLabels: number;
  /** Permitir imprimir productos con errores (tal como están). */
  allowErrors: boolean;
  setAllowErrors: (v: boolean) => void;
  onSel: (ids: string[], patch: Partial<Selection>) => void;
  onEdit: (id: string, edit: ProductEdit) => void;
  onRemap: () => void;
  onBack: () => void;
  onNext: () => void;
}

const PAGE = 60;

export function Review(p: Props) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>(p.summary.errors > 0 ? 'errores' : 'todos');
  const [limit, setLimit] = useState(PAGE);

  const visible = useMemo(() => {
    const needle = q
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '');
    return p.products.filter((x) => {
      if (filter === 'errores' && !x.hasError) return false;
      if (filter === 'advertencias' && (x.hasError || x.issues.length === 0)) return false;
      if (filter === 'seleccionados' && !p.sel[x.id]?.selected) return false;
      if (!needle) return true;
      const hay = `${x.name} ${x.codeText} ${x.code.code} ${x.row}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '');
      return needle.split(/\s+/).every((w) => hay.includes(w));
    });
  }, [p.products, p.sel, q, filter]);

  const blocked = (x: Product) => x.hasError && !p.allowErrors;
  const selectedCount = p.products.filter((x) => p.sel[x.id]?.selected && !blocked(x)).length;
  const visibleIds = visible.filter((x) => !blocked(x)).map((x) => x.id);
  const toggleAllow = (v: boolean) => {
    p.setAllowErrors(v);
    // al activarlo, marcar los productos con errores para que se impriman
    if (v) p.onSel(p.products.filter((x) => x.hasError).map((x) => x.id), { selected: true });
  };

  return (
    <section class="step-panel">
      <div class="review-head">
        <div>
          <div class="file-line">
            <b>{p.fileName}</b> · {p.mappingText}{' '}
            <button class="btn btn-link" type="button" onClick={p.onRemap}>
              Cambiar columnas
            </button>
          </div>
          <div class="chips">
            <Chip active={filter === 'todos'} onClick={() => setFilter('todos')}>
              Todos <b>{p.summary.total}</b>
            </Chip>
            <Chip active={filter === 'errores'} kind="error" onClick={() => setFilter('errores')}>
              Con errores <b>{p.summary.errors}</b>
            </Chip>
            <Chip active={filter === 'advertencias'} kind="warn" onClick={() => setFilter('advertencias')}>
              Avisos <b>{p.summary.warnings}</b>
            </Chip>
            <Chip active={filter === 'seleccionados'} kind="ok" onClick={() => setFilter('seleccionados')}>
              Seleccionados <b>{selectedCount}</b>
            </Chip>
          </div>
        </div>
        <div class="review-total">
          <div class="big-number">{p.totalLabels}</div>
          <div>etiquetas a imprimir</div>
        </div>
      </div>

      <div class="toolbar">
        <input
          class="search"
          type="search"
          placeholder="Buscar por nombre o código…"
          value={q}
          onInput={(e) => {
            setQ((e.target as HTMLInputElement).value);
            setLimit(PAGE);
          }}
        />
        <button class="btn" type="button" onClick={() => p.onSel(visibleIds, { selected: true })}>
          ☑ Marcar {visible.length === p.products.length ? 'todos' : 'visibles'}
        </button>
        <button class="btn" type="button" onClick={() => p.onSel(visibleIds, { selected: false })}>
          ☐ Desmarcar {visible.length === p.products.length ? 'todos' : 'visibles'}
        </button>
      </div>

      {p.summary.errors > 0 && (
        <div class={`alert ${p.allowErrors ? 'alert-warn' : 'alert-error'} allow-errors`}>
          <div>
            {p.allowErrors ? (
              <>
                <b>Se imprimirán también los {p.summary.errors} producto(s) con errores</b>, tal como están: sin precio → el espacio queda en
                blanco; código inválido → sin barras (se imprime el número). Desmarque los que no quiera.
              </>
            ) : (
              <>
                {p.summary.errors} producto(s) tienen errores y <b>no se imprimirán</b> hasta corregirlos. Use “Corregir” en cada tarjeta, arregle
                el Excel, o imprímalos de todos modos.
              </>
            )}
          </div>
          <label class="allow-toggle">
            <input type="checkbox" checked={p.allowErrors} onChange={(e) => toggleAllow((e.target as HTMLInputElement).checked)} />
            Imprimir aunque tengan errores
          </label>
        </div>
      )}

      {visible.length === 0 && <p class="muted center">No hay productos con este filtro.</p>}

      <div class="grid">
        {visible.slice(0, limit).map((x) => (
          <ProductCard key={x.id} product={x} sel={p.sel[x.id]} cfg={p.cfg} allowErrors={p.allowErrors} onSel={p.onSel} onEdit={p.onEdit} />
        ))}
      </div>
      {visible.length > limit && (
        <div class="center">
          <button class="btn" type="button" onClick={() => setLimit(limit + PAGE * 2)}>
            Mostrar más ({visible.length - limit} restantes)
          </button>
        </div>
      )}

      <div class="actions sticky-actions">
        <button class="btn" type="button" onClick={p.onBack}>
          ← Otro archivo
        </button>
        <button class="btn btn-primary btn-xl" type="button" disabled={p.totalLabels === 0} onClick={p.onNext}>
          Continuar a imprimir ({p.totalLabels}) →
        </button>
      </div>
    </section>
  );
}

function Chip(props: { active: boolean; kind?: string; onClick: () => void; children: ComponentChildren }) {
  return (
    <button type="button" class={`chip ${props.kind ?? ''} ${props.active ? 'active' : ''}`} onClick={props.onClick}>
      {props.children}
    </button>
  );
}

interface CardProps {
  product: Product;
  sel: Selection | undefined;
  cfg: LabelConfig;
  allowErrors: boolean;
  onSel: (ids: string[], patch: Partial<Selection>) => void;
  onEdit: (id: string, edit: ProductEdit) => void;
}

function ProductCard({ product: x, sel, cfg, allowErrors, onSel, onEdit }: CardProps) {
  const [editing, setEditing] = useState(false);
  const [layoutWarn, setLayoutWarn] = useState<string[]>([]);
  const data = useMemo(() => toLabelData(x, sel), [x.name, x.price, x.unit, x.code.code, x.code.kind, x.code.symbology, sel?.offer, sel?.before, sel?.expiry]);
  const offer = !!sel?.offer;
  const isBlocked = x.hasError && !allowErrors;
  const selected = !!sel?.selected && !isBlocked;
  const printable = (x.price !== null && !!x.name) || (allowErrors && (x.price !== null || !!x.name));
  const cls = x.hasError ? 'card has-error' : x.issues.length ? 'card has-warn' : 'card';

  return (
    <div class={`${cls} ${selected ? 'selected' : ''} ${offer ? 'is-offer' : ''}`}>
      <div class="card-top">
        <label class="check">
          <input
            type="checkbox"
            checked={selected}
            disabled={isBlocked}
            onChange={(e) => onSel([x.id], { selected: (e.target as HTMLInputElement).checked })}
          />
          <span>Fila {x.row}</span>
        </label>
        <label class="qty">
          Cant.
          <button type="button" class="qty-btn" aria-label="Menos" onClick={() => onSel([x.id], { qty: Math.max(1, (sel?.qty ?? 1) - 1) })}>
            −
          </button>
          <input
            type="number"
            min={1}
            max={500}
            value={sel?.qty ?? 1}
            onChange={(e) => {
              const v = Math.round(Number((e.target as HTMLInputElement).value));
              onSel([x.id], { qty: Math.max(1, Math.min(500, Number.isFinite(v) ? v : 1)) });
            }}
          />
          <button type="button" class="qty-btn" aria-label="Más" onClick={() => onSel([x.id], { qty: Math.min(500, (sel?.qty ?? 1) + 1) })}>
            +
          </button>
        </label>
      </div>
      <div class="preview-wrap" onClick={() => !isBlocked && onSel([x.id], { selected: !selected })}>
        {printable ? (
          <LabelPreview data={data} cfg={cfg} lazy onWarnings={setLayoutWarn} />
        ) : (
          <div class="label-placeholder" style={{ width: `calc(${cfg.widthMm}mm * var(--screen-scale,1))`, height: `calc(${cfg.heightMm}mm * var(--screen-scale,1))` }}>
            <div>{x.name || '(sin nombre)'}</div>
            <div>{x.price !== null ? formatPrice(x.price, cfg.price.currency) : '(sin precio)'}</div>
          </div>
        )}
      </div>
      {(x.issues.length > 0 || layoutWarn.length > 0) && (
        <ul class="issues">
          {x.issues.map((i, k) => (
            <li key={k} class={i.level}>
              {i.level === 'error' ? '⛔' : '⚠️'} {i.msg}
            </li>
          ))}
          {layoutWarn.map((w, k) => (
            <li key={'l' + k} class="warning">
              📐 {w}
            </li>
          ))}
        </ul>
      )}
      {printable && (
        <div class="offer-row">
          <button
            type="button"
            class={`btn btn-small offer-btn ${offer ? 'on' : ''}`}
            onClick={() => onSel([x.id], { offer: !offer, ...(!offer && !isBlocked ? { selected: true } : {}) })}
          >
            {offer ? '↩ Volver a etiqueta normal' : '✨ Convertir en oferta'}
          </button>
          {offer && (
            <label class="field-inline">
              Antes
              <input
                class="before-input"
                inputMode="decimal"
                placeholder="opcional"
                value={sel?.before ?? ''}
                onChange={(e) => onSel([x.id], { before: (e.target as HTMLInputElement).value })}
              />
            </label>
          )}
          {offer && (
            <label class="field-inline">
              Exp. el
              <input
                class="before-input expiry-input"
                placeholder={cfg.offer.expiry || 'opcional'}
                title="Fecha de vencimiento de la oferta (texto libre). Vacío = usa la de Ajustes."
                value={sel?.expiry ?? ''}
                onChange={(e) => onSel([x.id], { expiry: (e.target as HTMLInputElement).value })}
              />
            </label>
          )}
        </div>
      )}
      <div class="card-foot">
        <span class="code-text">{x.code.code || '—'}</span>
        <button class={`btn btn-small ${x.hasError ? 'btn-danger' : ''}`} type="button" onClick={() => setEditing(!editing)}>
          {editing ? 'Cerrar' : x.hasError ? 'Corregir' : 'Editar'}
        </button>
      </div>
      {editing && (
        <div class="edit-box">
          <label class="field">
            <span>Nombre</span>
            <input value={x.name} onChange={(e) => onEdit(x.id, { name: (e.target as HTMLInputElement).value })} />
          </label>
          <div class="edit-row">
            <label class="field">
              <span>Precio</span>
              <input inputMode="decimal" value={x.priceText} onChange={(e) => onEdit(x.id, { priceText: (e.target as HTMLInputElement).value })} />
            </label>
            <label class="field">
              <span>Código</span>
              <input inputMode="numeric" value={x.codeText} onChange={(e) => onEdit(x.id, { codeText: (e.target as HTMLInputElement).value })} />
            </label>
          </div>
          <p class="muted small">Los cambios sólo afectan a estas etiquetas, no al archivo de Excel.</p>
        </div>
      )}
    </div>
  );
}
