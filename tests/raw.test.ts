import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type LabelConfig } from '../src/config';
import { utilityCommand } from '../src/drivers/utility';

const dec = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('comandos de mantenimiento', () => {
  const cfg: LabelConfig = structuredClone(DEFAULT_CONFIG);

  it('TSPL calibrar define tamaño y gap antes de GAPDETECT', () => {
    const s = dec(utilityCommand('tspl', 'calibrar', cfg));
    expect(s).toContain('SIZE 80 mm,30 mm\r\n');
    expect(s).toContain('GAP 3 mm,0 mm\r\n');
    expect(s.trim().endsWith('GAPDETECT')).toBe(true);
  });

  it('TSPL con rotación 90° usa 30 × 80 mm', () => {
    expect(dec(utilityCommand('tspl', 'avanzar', { ...cfg, rotation: 90 }))).toContain('SIZE 30 mm,80 mm');
  });

  it('ZPL', () => {
    expect(dec(utilityCommand('zpl', 'calibrar', cfg)).trim()).toBe('~JC');
    expect(dec(utilityCommand('zpl', 'autoprueba', cfg)).trim()).toBe('~WC');
  });
});
