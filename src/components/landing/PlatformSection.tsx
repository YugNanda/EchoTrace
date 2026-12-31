import {
  Activity,
  Archive,
  AudioWaveform,
  FileSearch,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { PLATFORM_CAPABILITIES } from '@/data/mockPhase1';

const ICON_MAP = {
  AudioWaveform,
  Activity,
  UserCheck,
  ShieldAlert,
  Archive,
  FileSearch,
} as const;

export function PlatformSection() {
  return (
    <section
      id="platform"
      className="border-t border-et-border bg-et-secondary py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[#22D3EE] uppercase">
            Platform Architecture
          </p>
          <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.025em] text-[#F8FAFC] sm:text-[34px]">
            Engineered as security infrastructure, not a chatbot wrapper.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[#94A3B8]">
            Six coordinated modules cover acoustic inspection, behavioral coercion signals,
            trusted identity verification, payment gating, and post-incident documentation.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-et-border bg-et-border md:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_CAPABILITIES.map((cap) => {
            const Icon = ICON_MAP[cap.icon];
            return (
              <div
                key={cap.index}
                className="flex flex-col justify-between bg-et-surface p-5 transition-colors duration-150 hover:bg-et-elevated"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-md border border-[#253244] bg-[#0D1119] text-[#22D3EE]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B] tabular">
                      MOD {cap.index}
                    </span>
                  </div>
                  <h3 className="mt-5 text-[16px] font-semibold tracking-[-0.015em] text-[#F8FAFC]">
                    {cap.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#94A3B8]">
                    {cap.description}
                  </p>
                </div>
                <p className="mt-5 border-t border-[#253244] pt-3 font-mono text-[11px] text-[#64748B]">
                  {cap.meta}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

