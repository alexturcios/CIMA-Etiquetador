/** Comandos de mantenimiento para pruebas en vivo (calibrar sensor, autoprueba, avanzar). */
import type { LabelConfig } from '../config';
import { cp1252, setup } from './tspl';

export type UtilityKind = 'calibrar' | 'autoprueba' | 'avanzar';

export const UTILITY_LABELS: Record<UtilityKind, string> = {
  calibrar: 'Calibrar sensor de etiquetas',
  autoprueba: 'Imprimir página de configuración',
  avanzar: 'Avanzar una etiqueta',
};

export function utilityCommand(lang: 'zpl' | 'tspl', kind: UtilityKind, cfg: LabelConfig): Uint8Array {
  if (lang === 'zpl') {
    const zpl = { calibrar: '~JC', autoprueba: '~WC', avanzar: '^XA^XZ' }[kind];
    return new TextEncoder().encode(zpl + '\n');
  }
  // TSPL: definir tamaño/gap antes de calibrar para que la impresora guarde la medida correcta
  const lines = kind === 'autoprueba' ? ['SELFTEST'] : [...setup(cfg), kind === 'calibrar' ? 'GAPDETECT' : 'FORMFEED'];
  return cp1252(lines.join('\r\n') + '\r\n');
}
