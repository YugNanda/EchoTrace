import { Check, Minus } from 'lucide-react';
import { evaluatePasswordStrength } from '@/lib/utils';
import { cn } from '@/lib/utils';

interface PasswordStrengthMeterProps {
  password: string;
}

const RULE_LABELS = [
  { key: 'length', label: '10+ characters' },
  { key: 'uppercase', label: 'Uppercase letter' },
  { key: 'lowercase', label: 'Lowercase letter' },
  { key: 'number', label: 'Numeric digit' },
  { key: 'symbol', label: 'Special character' },
] as const;

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const result = evaluatePasswordStrength(password);

  return (
    <div className="mt-2.5 rounded-md border border-[#253244] bg-[#0D1119] p-3">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-mono tracking-[0.04em] text-[#64748B] uppercase">
          Password Strength
        </span>
        <span className="font-medium" style={{ color: result.color }}>
          {result.label}
        </span>
      </div>

      {/* 4-segment indicator */}
      <div className="mt-2 grid grid-cols-4 gap-1.5" role="meter" aria-valuenow={result.score} aria-valuemin={0} aria-valuemax={4}>
        {[1, 2, 3, 4].map((seg) => {
          const active = result.score >= seg;
          return (
            <div
              key={seg}
              className="h-1.5 rounded-[2px] bg-[#17212D] transition-colors duration-200"
              style={active ? { backgroundColor: result.color } : undefined}
            />
          );
        })}
      </div>

      {/* Compact rule checklist */}
      <ul className="mt-3 grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2">
        {RULE_LABELS.map((rule) => {
          const passed = result.checks[rule.key];
          return (
            <li
              key={rule.key}
              className={cn(
                'flex items-center gap-1.5 text-[11px] transition-colors',
                passed ? 'text-[#F8FAFC]' : 'text-[#64748B]'
              )}
            >
              {passed ? (
                <Check className="h-3 w-3 shrink-0 text-[#34D399]" aria-hidden="true" />
              ) : (
                <Minus className="h-3 w-3 shrink-0 text-[#64748B]" aria-hidden="true" />
              )}
              <span>{rule.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

