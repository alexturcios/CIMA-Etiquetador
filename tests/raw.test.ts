import { describe, expect, it } from 'vitest';
import { ROLL_CONFIG, type LabelConfig } from '../src/config';
import { utilityCommand } from '../src/drivers/utility';

const dec = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('comandos de mantenimiento', () => {
  const cfg: LabelConfig = structuredClone(ROLL_CONFIG);

  it('TSPL calibrar define tamaño y gap antes de GAPDETECT', () => {
    const s = dec(utilityCommand('tspl', 'calibrar', cfg));
    expect(s).toContain('SIZE 80.2 mm,35 mm\r\n');
    expect(s).toContain('GAP 3 mm,0 mm\r\n');
    expect(s.trim().endsWith('GAPDETECT')).toBe(true);
  });

  it('TSPL con rotación 90° intercambia ancho y alto', () => {
    expect(dec(utilityCommand('tspl', 'avanzar', { ...cfg, rotation: 90 }))).toContain('SIZE 35 mm,80.2 mm');
  });

  it('ZPL', () => {
    expect(dec(utilityCommand('zpl', 'calibrar', cfg)).trim()).toBe('~JC');
    expect(dec(utilityCommand('zpl', 'autoprueba', cfg)).trim()).toBe('~WC');
  });
});

describe('rollo 80.2×35 y cortador', () => {
  it('ajustes guardados antiguos toman el tamaño nuevo, sin perder lo demás', async () => {
    const { mergeConfig } = await import('../src/config');
    const c = mergeConfig(ROLL_CONFIG, { heightMm: 30, offsetYmm: 0, dpi: 300, rotation: 90 });
    expect([c.heightMm, c.offsetYmm, c.dpi, c.rotation, c.version]).toEqual([35, 0, 300, 90, 2]);
    // ya migrado: se respeta lo que elija el usuario
    expect(mergeConfig(ROLL_CONFIG, { version: 2, heightMm: 50, offsetYmm: 0 }).heightMm).toBe(50);
  });

  it('comando de corte', () => {
    const on = { ...ROLL_CONFIG, raw: { ...ROLL_CONFIG.raw, cutter: true } };
    expect(dec(utilityCommand('tspl', 'avanzar', on))).toContain('SET CUTTER 1');
    expect(dec(utilityCommand('tspl', 'avanzar', ROLL_CONFIG))).toContain('SET CUTTER OFF');
  });
});
