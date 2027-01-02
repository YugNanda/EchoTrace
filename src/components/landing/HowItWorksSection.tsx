import { ArrowRight } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';

export function HowItWorksSection() {
  const { t } = useLanguage();

  return (
    <section
      id="how-it-works"
      className="border-t border-et-border bg-et-secondary py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[#22D3EE] uppercase">
            {t.landing.howEyebrow}
          </p>
          <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.025em] text-[#F8FAFC] sm:text-[34px]">
            {t.landing.howTitle}
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {t.landing.workflowSteps.map((item, idx) => (
            <div
              key={item.step}
              className="relative flex flex-col justify-between rounded-lg border border-[#253244] bg-[#121923] p-5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-semibold text-[#22D3EE] tabular">
                    {item.step}
                  </span>
                  {idx < t.landing.workflowSteps.length - 1 && (
                    <ArrowRight
                      className="hidden h-3.5 w-3.5 text-[#324359] lg:block"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <h3 className="mt-4 text-[15px] font-semibold text-[#F8FAFC]">{item.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#94A3B8]">
                  {item.description}
                </p>
              </div>
              <p className="mt-5 border-t border-[#253244] pt-3 font-mono text-[10.5px] tracking-[0.04em] text-[#64748B] uppercase">
                {item.spec}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

