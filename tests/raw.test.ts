import { describe, expect, it } from 'vitest';
import { ROLL_CONFIG, type LabelConfig } from '../src/config';
import { utilityCommand } from '../src/drivers/utility';

const dec = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('comandos de mantenimiento', () => {
  const cfg: LabelConfig = structuredClone(ROLL_CONFIG);

  it('TSPL calibrar define tamaño y gap antes de GAPDETECT', () => {
    const s = dec(utilityCommand('tspl', 'calibrar', cfg));
    expect(s).toContain('SIZE 80 mm,40 mm\r\n');
    expect(s).toContain('GAP 3 mm,0 mm\r\n');
    expect(s.trim().endsWith('GAPDETECT')).toBe(true);
  });

  it('TSPL con rotación 90° usa 30 × 80 mm', () => {
    expect(dec(utilityCommand('tspl', 'avanzar', { ...cfg, rotation: 90 }))).toContain('SIZE 40 mm,80 mm');
  });

  it('ZPL', () => {
    expect(dec(utilityCommand('zpl', 'calibrar', cfg)).trim()).toBe('~JC');
    expect(dec(utilityCommand('zpl', 'autoprueba', cfg)).trim()).toBe('~WC');
  });
});

describe('80×40 y cortador', () => {
  it('ajustes guardados antiguos pasan a 80×40 con corrimiento 9.75, sin perder lo demás', async () => {
    const { mergeConfig } = await import('../src/config');
    const c = mergeConfig(ROLL_CONFIG, { heightMm: 30, offsetYmm: 0, dpi: 300, rotation: 90 });
    expect([c.heightMm, c.offsetYmm, c.dpi, c.rotation, c.version]).toEqual([40, 9.75, 300, 90, 3]);
    // ya migrado: se respeta lo que elija el usuario
    expect(mergeConfig(ROLL_CONFIG, { version: 2, heightMm: 50, offsetYmm: 0 }).heightMm).toBe(50);
  });

  it('comando de corte', () => {
    const on = { ...ROLL_CONFIG, raw: { ...ROLL_CONFIG.raw, cutter: true } };
    expect(dec(utilityCommand('tspl', 'avanzar', on))).toContain('SET CUTTER 1');
    expect(dec(utilityCommand('tspl', 'avanzar', ROLL_CONFIG))).toContain('SET CUTTER OFF');
  });
});
