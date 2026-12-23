import { useEffect, useRef, useState } from 'preact/hooks';
import { dotsPerMm, type LabelConfig } from '../config';
import { bitmapToImageData } from '../lib/bitmap';
import { renderOffer } from '../lib/offer';
import { renderLabel, type LabelData } from '../lib/render';

interface Props {
  data: LabelData;
  cfg: LabelConfig;
  /** Renderizar sólo cuando sea visible (listas largas). */
  lazy?: boolean;
  /** Multiplicador extra sobre la escala real. */
  zoom?: number;
  onWarnings?: (w: string[]) => void;
}

/** Vista previa a ESCALA REAL (CSS mm × escala de pantalla) del mapa de bits de 1 bit que se imprimirá. */
export function LabelPreview({ data, cfg, lazy = false, zoom = 1, onWarnings }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(!lazy);

  useEffect(() => {
    if (!lazy || visible || !ref.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [lazy, visible]);

  useEffect(() => {
    if (!visible || !ref.current) return;
    try {
      if (data.offer && cfg.format === 'hoja') {
        const r = renderOffer(data, cfg);
        const c = ref.current;
        c.width = r.canvas.width;
        c.height = r.canvas.height;
        c.getContext('2d')!.drawImage(r.canvas as CanvasImageSource, 0, 0);
        onWarnings?.(r.warnings);
        return;
      }
      const { bitmap, layout } = renderLabel(data, cfg);
      const c = ref.current;
      c.width = bitmap.w;
      c.height = bitmap.h;
      c.getContext('2d')!.putImageData(bitmapToImageData(bitmap), 0, 0);
      onWarnings?.(layout.warnings);
    } catch (e) {
      onWarnings?.([`No se pudo dibujar: ${(e as Error).message}`]);
    }
  }, [visible, data, cfg]);

  const dpm = dotsPerMm(cfg);
  const wMm = Math.round(cfg.widthMm * dpm) / dpm;
  const hMm = Math.round(cfg.heightMm * dpm) / dpm;
  return (
    <canvas
      ref={ref}
      class="label-canvas"
      width={Math.round(cfg.widthMm * dpm)}
      height={Math.round(cfg.heightMm * dpm)}
      style={{
        width: `calc(${wMm}mm * var(--screen-scale, 1) * ${zoom})`,
        height: `calc(${hMm}mm * var(--screen-scale, 1) * ${zoom})`,
      }}
      aria-label={`Etiqueta: ${data.name}`}
    />
  );
}
