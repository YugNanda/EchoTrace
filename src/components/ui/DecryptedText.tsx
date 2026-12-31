import { useEffect, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/lib/utils';

const HEX_CHARS = '0123456789ABCDEF';

interface DecryptedTextProps {
  text: string;
  className?: string;
  active?: boolean;
  speedMs?: number;
}

/**
 * Selective React Bits-style crisp technical text reveal.
 * Used sparingly for verification fingerprints and security labels.
 */
export function DecryptedText({
  text,
  className,
  active = true,
  speedMs = 24,
}: DecryptedTextProps) {
  const reducedMotion = useReducedMotion();
  const [output, setOutput] = useState(text);

  useEffect(() => {
    if (!active || reducedMotion) {
      setOutput(text);
      return;
    }

    let iteration = 0;
    const total = text.length;

    const timer = window.setInterval(() => {
      const next = text
        .split('')
        .map((char, idx) => {
          if (char === ' ' || char === '·' || char === '-' || char === ':') return char;
          if (idx < iteration) return char;
          return HEX_CHARS[Math.floor(Math.random() * HEX_CHARS.length)];
        })
        .join('');

      setOutput(next);
      iteration += 1.25;

      if (iteration >= total) {
        setOutput(text);
        window.clearInterval(timer);
      }
    }, speedMs);

    return () => window.clearInterval(timer);
  }, [text, active, speedMs, reducedMotion]);

  return <span className={cn('font-mono tabular', className)}>{output}</span>;
}

