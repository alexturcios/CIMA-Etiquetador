/**
 * SimulatorDriver: muestra cada etiqueta como la "ve" el cabezal (1 bit, dpi configurados, rotación aplicada).
 * La interfaz (modal) se registra con `setSimulatorView`.
 */
import type { LabelConfig } from '../config';
import type { LabelJob } from '../lib/labels';
import type { PrintDriver } from './types';

export type SimulatorView = (labels: LabelJob[], cfg: LabelConfig) => void;
let view: SimulatorView | null = null;

export function setSimulatorView(v: SimulatorView | null): void {
  view = v;
}

export class SimulatorDriver implements PrintDriver {
  id = 'simulator' as const;
  name = 'Simulador';
  description = 'Muestra en pantalla los puntos exactos que quemaría el cabezal térmico. No imprime nada.';

  async render(labels: LabelJob[], cfg: LabelConfig): Promise<void> {
    if (!view) throw new Error('Simulador no disponible');
    view(labels, cfg);
  }
}
