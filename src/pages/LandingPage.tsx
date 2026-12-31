import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { animate, stagger } from 'animejs';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Navbar } from '@/components/landing/Navbar';
import { HeroSignalPanel } from '@/components/landing/HeroSignalPanel';
import { PlatformSection } from '@/components/landing/PlatformSection';
import { ProtectionSection } from '@/components/landing/ProtectionSection';
import { HowItWorksSection } from '@/components/landing/HowItWorksSection';
import { SecuritySection } from '@/components/landing/SecuritySection';
import { Footer } from '@/components/landing/Footer';
import { Button } from '@/components/ui/Button';
import { TechnicalCanvas } from '@/components/ui/TechnicalCanvas';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { ROUTES } from '@/constants';

const TRUST_METRICS = [
  { label: 'Detection Posture', value: 'Multi-Signal', detail: 'Spectral + behavioral' },
  { label: 'Verification Flow', value: 'Out-of-Band', detail: 'Dual-channel checks' },
  { label: 'Response Guidance', value: '1930 Ready', detail: 'Evidence preservation' },
];

export function LandingPage() {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const container = heroRef.current;
    if (!container || reducedMotion) return;

    const targets = container.querySelectorAll<HTMLElement>('[data-hero-reveal]');
    if (!targets.length) return;

    animate(targets, {
      opacity: [0, 1],
      translateY: [12, 0],
      duration: 560,
      delay: stagger(65),
      ease: 'outExpo',
    });
  }, [reducedMotion]);

  return (
    <div className="flex min-h-screen flex-col bg-et-bg text-et-text">
      <Navbar />

      <main className="flex-1">
        {/* Tight, above-the-fold balanced Hero */}
        <section className="relative overflow-hidden border-b border-et-border bg-et-bg">
          <TechnicalCanvas mode="grid" intensity="subtle" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 68% 52% at 50% 0%, var(--hero-glow), transparent 68%)',
            }}
          />

          <div
            ref={heroRef}
            className="relative z-10 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:py-14"
          >
            <div className="grid grid-cols-1 items-center gap-9 lg:grid-cols-12 lg:gap-8">
              <div className="lg:col-span-6">
                <div
                  data-hero-reveal
                  className="inline-flex items-center gap-2 rounded border border-et-border bg-et-surface px-2.5 py-1 font-mono text-[10.5px] tracking-[0.06em] text-et-text-secondary uppercase"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-et-cyan" aria-hidden="true" />
                  <span>Voice Fraud Intelligence Platform</span>
                </div>

                <h1
                  data-hero-reveal
                  className="mt-4 text-[34px] leading-[1.09] font-semibold tracking-[-0.032em] text-et-text sm:text-[42px] lg:text-[46px]"
                >
                  Trust the Voice.
                  <br />
                  <span className="text-et-cyan">Verify the Identity.</span>
                </h1>

                <p
                  data-hero-reveal
                  className="mt-4 max-w-lg text-[14.5px] leading-[1.6] text-et-text-secondary sm:text-[15px]"
                >
                  Detect synthetic voice impersonation, identify suspicious financial requests
                  and prevent voice-based fraud before money leaves your account.
                </p>

                <div data-hero-reveal className="mt-6 flex flex-wrap items-center gap-2.5">
                  <Link to={ROUTES.signup}>
                    <Button
                      variant="primary"
                      size="md"
                      rightIcon={<ArrowRight className="h-4 w-4" />}
                    >
                      Get Protected
                    </Button>
                  </Link>
                  <a href="#platform">
                    <Button variant="secondary" size="md">
                      Explore Platform
                    </Button>
                  </a>
                </div>

                <dl
                  data-hero-reveal
                  className="mt-8 grid grid-cols-1 gap-3.5 border-t border-et-border pt-5 sm:grid-cols-3"
                >
                  {TRUST_METRICS.map((item) => (
                    <div key={item.label}>
                      <dt className="font-mono text-[9.5px] tracking-[0.08em] text-et-text-muted uppercase">
                        {item.label}
                      </dt>
                      <dd className="mt-0.5 text-[13.5px] font-semibold text-et-text">
                        {item.value}
                      </dd>
                      <p className="mt-0.5 text-[11px] text-et-text-muted">{item.detail}</p>
                    </div>
                  ))}
                </dl>
              </div>

              <div data-hero-reveal className="lg:col-span-6">
                <HeroSignalPanel />
              </div>
            </div>
          </div>
        </section>

        <PlatformSection />
        <ProtectionSection />
        <HowItWorksSection />
        <SecuritySection />
      </main>

      <Footer />
    </div>
  );
}
