import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

interface TechnicalCanvasProps {
  className?: string;
  mode?: 'grid' | 'signal';
  intensity?: 'low' | 'subtle';
}

/**
 * Restrained HTML5 Canvas technical backdrop adapting cleanly to
 * Rosé Pine Dawn, Catppuccin Latte, and Obsidian Dark themes.
 */
export function TechnicalCanvas({
  className,
  mode = 'grid',
  intensity = 'subtle',
}: TechnicalCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let phase = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      const isDawn = theme === 'rose-pine-dawn';
      const isLatte = theme === 'catppuccin-latte';
      const gridSize = mode === 'signal' ? 40 : 48;
      const lineAlpha = intensity === 'low' ? 0.14 : 0.2;
      const crossAlpha = intensity === 'low' ? 0.2 : 0.28;

      ctx.strokeStyle = isDawn
        ? `rgba(152, 147, 165, ${lineAlpha})`
        : isLatte
          ? `rgba(140, 143, 161, ${lineAlpha})`
          : `rgba(37, 50, 68, ${lineAlpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += gridSize) {
        const px = Math.floor(x) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (let y = 0; y <= height; y += gridSize) {
        const py = Math.floor(y) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();

      ctx.strokeStyle = isDawn
        ? `rgba(40, 105, 131, ${crossAlpha})`
        : isLatte
          ? `rgba(23, 146, 153, ${crossAlpha})`
          : `rgba(56, 189, 248, ${crossAlpha})`;
      for (let x = gridSize; x < width; x += gridSize * 2) {
        for (let y = gridSize; y < height; y += gridSize * 2) {
          ctx.beginPath();
          ctx.moveTo(x - 3, y + 0.5);
          ctx.lineTo(x + 4, y + 0.5);
          ctx.moveTo(x + 0.5, y - 3);
          ctx.lineTo(x + 0.5, y + 4);
          ctx.stroke();
        }
      }

      if (mode === 'signal') {
        const centerY = height * 0.52;
        const traces = [
          {
            amp: 24,
            freq: 0.011,
            speed: 1,
            color: isDawn
              ? 'rgba(40, 105, 131, 0.24)'
              : isLatte
                ? 'rgba(23, 146, 153, 0.22)'
                : 'rgba(34, 211, 238, 0.22)',
          },
          {
            amp: 14,
            freq: 0.019,
            speed: -0.65,
            color: isDawn
              ? 'rgba(180, 99, 122, 0.16)'
              : isLatte
                ? 'rgba(32, 159, 181, 0.14)'
                : 'rgba(56, 189, 248, 0.13)',
          },
        ];

        traces.forEach((trace) => {
          ctx.beginPath();
          ctx.strokeStyle = trace.color;
          ctx.lineWidth = 1.1;
          for (let x = 0; x <= width; x += 4) {
            const norm = x / Math.max(width, 1);
            const envelope = Math.sin(norm * Math.PI);
            const y =
              centerY +
              Math.sin(x * trace.freq + phase * trace.speed) * trace.amp * envelope;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        });
      }

      if (!reducedMotion && mode === 'signal') {
        phase += 0.016;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    draw();

    const observer = new ResizeObserver(() => {
      resize();
      if (reducedMotion || mode === 'grid') draw();
    });
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [mode, intensity, reducedMotion, theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 block h-full w-full', className)}
    />
  );
}
