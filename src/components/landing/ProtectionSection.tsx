import { Check } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { useLanguage } from '@/hooks/useLanguage';

export function ProtectionSection() {
  const { t } = useLanguage();

  return (
    <section
      id="protection"
      className="border-t border-et-border bg-et-bg py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[#22D3EE] uppercase">
              {t.landing.protectionEyebrow}
            </p>
            <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.025em] text-[#F8FAFC] sm:text-[34px]">
              {t.landing.protectionTitle}
            </h2>
          </div>
          <p className="max-w-md text-[14px] leading-relaxed text-[#94A3B8]">
            {t.landing.protectionSubtitle}
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {t.landing.protectionLayers.map((layer, idx) => (
            <div
              key={layer.vector}
              className="flex flex-col justify-between rounded-lg border border-[#253244] bg-[#121923] p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={idx < 2 ? 'critical' : 'warning'} dot>
                    {layer.threatLevel} {t.landing.exposureSuffix}
                  </Badge>
                </div>
                <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.015em] text-[#F8FAFC]">
                  {layer.vector}
                </h3>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#94A3B8]">
                  {layer.summary}
                </p>
              </div>

              <div className="mt-6 border-t border-[#253244] pt-4">
                <p className="mb-2.5 font-mono text-[10px] tracking-[0.08em] text-[#64748B] uppercase">
                  {t.landing.primaryControls}
                </p>
                <ul className="space-y-2">
                  {layer.controls.map((control) => (
                    <li
                      key={control}
                      className="flex items-center gap-2.5 text-[13px] text-[#F8FAFC]"
                    >
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-[#22D3EE]/35 bg-[#22D3EE]/10 text-[#22D3EE]">
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                      <span>{control}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

