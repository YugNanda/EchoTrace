import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

interface PulseWaveformProps {
  variant?: 'nominal' | 'alert' | 'caution' | 'idle';
  height?: number;
  active?: boolean;
  speed?: number;
  className?: string;
}

/**
 * Smooth moving acoustic pulse oscilloscope rendered on HTML5 Canvas.
 * Replaces static rectangular bars with a calibrated, continuous signal trace.
 */
export function PulseWaveform({
  variant = 'nominal',
  height = 96,
  active = true,
  speed = 1,
  className,
}: PulseWaveformProps) {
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
    let offset = 0;

    const isDawn = theme === 'rose-pine-dawn';
    const isLatte = theme === 'catppuccin-latte';

    const palette = (() => {
      if (variant === 'alert') {
        const primary = isDawn ? '#b4637a' : isLatte ? '#d20f39' : '#f87171';
        return {
          primary,
          secondary: isDawn
            ? 'rgba(180, 99, 122, 0.28)'
            : isLatte
              ? 'rgba(210, 15, 57, 0.26)'
              : 'rgba(248, 113, 113, 0.28)',
          fill: isDawn
            ? 'rgba(180, 99, 122, 0.09)'
            : isLatte
              ? 'rgba(210, 15, 57, 0.08)'
              : 'rgba(248, 113, 113, 0.09)',
          dot: primary,
        };
      }
      if (variant === 'caution') {
        const primary = isDawn ? '#c27803' : isLatte ? '#df8e1d' : '#fbbf24';
        return {
          primary,
          secondary: isDawn
            ? 'rgba(194, 120, 3, 0.26)'
            : isLatte
              ? 'rgba(223, 142, 29, 0.26)'
              : 'rgba(251, 191, 36, 0.26)',
          fill: isDawn
            ? 'rgba(194, 120, 3, 0.07)'
            : isLatte
              ? 'rgba(223, 142, 29, 0.07)'
              : 'rgba(251, 191, 36, 0.08)',
          dot: primary,
        };
      }
      if (variant === 'idle') {
        const primary = isDawn ? '#908ca0' : isLatte ? '#7c7f93' : '#64748b';
        return {
          primary,
          secondary: isDawn
            ? 'rgba(144, 140, 160, 0.25)'
            : isLatte
              ? 'rgba(124, 127, 147, 0.25)'
              : 'rgba(100, 116, 139, 0.25)',
          fill: 'rgba(124, 127, 147, 0.05)',
          dot: primary,
        };
      }
      const primary = isDawn ? '#286983' : isLatte ? '#179299' : '#22d3ee';
      return {
        primary,
        secondary: isDawn
          ? 'rgba(86, 148, 159, 0.30)'
          : isLatte
            ? 'rgba(32, 159, 181, 0.28)'
            : 'rgba(52, 211, 153, 0.30)',
        fill: isDawn
          ? 'rgba(40, 105, 131, 0.09)'
          : isLatte
            ? 'rgba(23, 146, 153, 0.08)'
            : 'rgba(34, 211, 238, 0.08)',
        dot: primary,
      };
    })();

    const gridColor = isDawn
      ? 'rgba(152, 147, 165, 0.22)'
      : isLatte
        ? 'rgba(140, 143, 161, 0.22)'
        : 'rgba(37, 50, 68, 0.52)';
    const baselineColor = isDawn
      ? 'rgba(121, 117, 147, 0.34)'
      : isLatte
        ? 'rgba(108, 111, 133, 0.32)'
        : 'rgba(50, 67, 89, 0.65)';

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const pulseEnvelope = (t: number, sharp: boolean): number => {
      // Smooth repeating acoustic/cardiac-style pulse packet
      const period = sharp ? 0.22 : 0.29;
      const local = ((t % period) + period) % period;
      const norm = local / period;

      // Primary sharp spike + small echo lobe + calm baseline
      const p1 = Math.exp(-Math.pow((norm - 0.34) / (sharp ? 0.036 : 0.048), 2));
      const p2 = -0.52 * Math.exp(-Math.pow((norm - 0.41) / (sharp ? 0.028 : 0.038), 2));
      const p3 = 0.28 * Math.exp(-Math.pow((norm - 0.54) / 0.055, 2));
      const p0 = 0.14 * Math.exp(-Math.pow((norm - 0.22) / 0.04, 2));
      return p0 + p1 + p2 + p3;
    };

    const sampleY = (x: number, phaseShift: number, centerY: number, amp: number, echo = false) => {
      const u = x / Math.max(width, 1);
      const t = u + phaseShift * 0.0022;
      const edgeFade = Math.sin(u * Math.PI);
      const envelope = 0.35 + 0.65 * Math.pow(edgeFade, 0.45);

      if (variant === 'idle') {
        return centerY + Math.sin(t * 24) * 2.5 * envelope;
      }

      const sharp = variant === 'alert';
      const carrier = pulseEnvelope(t + (echo ? 0.04 : 0), sharp);
      const harmonic = sharp
        ? Math.sin(t * 96) * 0.12 * Math.abs(carrier)
        : Math.sin(t * 42) * 0.08 * envelope;
      return centerY - (carrier + harmonic) * amp * envelope;
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      const centerY = height * 0.54;
      const amp = height * (variant === 'alert' ? 0.4 : 0.34);

      // Subtle calibration grid lines
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const colStep = 48;
      for (let x = colStep; x < width; x += colStep) {
        ctx.moveTo(Math.floor(x) + 0.5, 0);
        ctx.lineTo(Math.floor(x) + 0.5, height);
      }
      ctx.stroke();

      // Center horizontal reference axis
      ctx.strokeStyle = baselineColor;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(0, Math.floor(centerY) + 0.5);
      ctx.lineTo(width, Math.floor(centerY) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Secondary trailing echo wave
      ctx.beginPath();
      ctx.strokeStyle = palette.secondary;
      ctx.lineWidth = 1.2;
      for (let x = 0; x <= width; x += 2) {
        const y = sampleY(x, offset - 8, centerY, amp * 0.65, true);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Primary moving pulse wave + subtle fill beneath curve
      ctx.beginPath();
      for (let x = 0; x <= width; x += 2) {
        const y = sampleY(x, offset, centerY, amp);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = palette.primary;
      ctx.lineWidth = 1.85;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // Soft gradient fade fill under the pulse
      ctx.lineTo(width, centerY);
      ctx.lineTo(0, centerY);
      ctx.closePath();
      ctx.fillStyle = palette.fill;
      ctx.fill();

      // Moving focal scan head dot along the wave
      const headX = active && !reducedMotion
        ? ((offset * 2.1) % Math.max(width, 1) + width) % Math.max(width, 1)
        : width * 0.62;
      const headY = sampleY(headX, offset, centerY, amp);
      ctx.beginPath();
      ctx.arc(headX, headY, 3, 0, Math.PI * 2);
      ctx.fillStyle = palette.dot;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(headX, headY, 6.5, 0, Math.PI * 2);
      ctx.strokeStyle = palette.secondary;
      ctx.lineWidth = 1;
      ctx.stroke();

      if (active && !reducedMotion) {
        offset += 1.05 * speed;
        rafId = window.requestAnimationFrame(render);
      }
    };

    resize();
    render();

    const observer = new ResizeObserver(() => {
      resize();
      if (!active || reducedMotion) render();
    });
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [variant, height, active, speed, reducedMotion, theme]);

  return (
    <div className={cn('relative w-full overflow-hidden', className)} style={{ height }}>
      <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
    </div>
  );
}

