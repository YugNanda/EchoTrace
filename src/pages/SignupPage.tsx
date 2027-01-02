import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail, User } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useToast } from '@/hooks/useToast';
import { evaluatePasswordStrength, isValidEmail } from '@/lib/utils';
import { ROUTES } from '@/constants';

interface SignupErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  acceptedTerms?: string;
}

const SCRAMBLE_TARGET = 'PROVISIONED 4C8E';

export function SignupPage() {
  const navigate = useNavigate();
  const { signUpWithApi } = useAuth();
  const { pushToast } = useToast();
  const reducedMotion = useReducedMotion();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState<SignupErrors>({});
  const [isScrambling, setIsScrambling] = useState(false);
  const [scrambleLabel, setScrambleLabel] = useState('Create Account');

  const timersRef = useRef<{ interval?: number; timeout?: number }>({});

  useEffect(() => {
    return () => {
      if (timersRef.current.interval) window.clearInterval(timersRef.current.interval);
      if (timersRef.current.timeout) window.clearTimeout(timersRef.current.timeout);
    };
  }, []);

  const validate = (): boolean => {
    const next: SignupErrors = {};

    if (!fullName.trim() || fullName.trim().length < 2) {
      next.fullName = 'Enter your full name.';
    }
    if (!email.trim()) {
      next.email = 'Work or personal email is required.';
    } else if (!isValidEmail(email)) {
      next.email = 'Enter a valid email address.';
    }

    const strength = evaluatePasswordStrength(password);
    if (!password) {
      next.password = 'Create a password for your account.';
    } else if (strength.score < 2) {
      next.password = 'Use at least 8 characters with mixed case, numbers, or symbols.';
    }

    if (!confirmPassword) {
      next.confirmPassword = 'Confirm your password.';
    } else if (confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
    }

    if (!acceptedTerms) {
      next.acceptedTerms = 'You must accept the terms and privacy notice to continue.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!validate() || isScrambling) return;

    setIsScrambling(true);

    const finishSignup = async () => {
      const outcome = await signUpWithApi({ fullName, email, password });
      if (timersRef.current.interval) window.clearInterval(timersRef.current.interval);
      setIsScrambling(false);

      if (!outcome.ok) {
        setErrors({ email: outcome.error || 'Could not create account.' });
        setScrambleLabel('Create Account');
        pushToast({
          variant: 'critical',
          title: 'Registration failed',
          description: outcome.error || 'Please review your details and try again.',
        });
        return;
      }

      pushToast({
        variant: 'success',
        title: outcome.mode === 'live' ? 'Account created (Live API)' : 'Account created',
        description: 'Enroll up to 5 trusted voices in your Voiceprint Vault.',
      });
      navigate(ROUTES.voiceprintVault, { replace: true });
    };

    if (reducedMotion) {
      void finishSignup();
      return;
    }

    let step = 0;
    const totalSteps = 14;
    const hexChars = '0123456789ABCDEF';

    timersRef.current.interval = window.setInterval(() => {
      step += 1;
      const locked = Math.floor((step / totalSteps) * SCRAMBLE_TARGET.length);
      const next = SCRAMBLE_TARGET.split('')
        .map((char, idx) => {
          if (char === ' ') return ' ';
          if (idx < locked) return char;
          return hexChars[Math.floor(Math.random() * hexChars.length)];
        })
        .join('');
      setScrambleLabel(next);
    }, 55);

    timersRef.current.timeout = window.setTimeout(() => {
      void finishSignup();
    }, 850);
  };

  return (
    <AuthLayout
      panelTitle="Establish a verified workspace for voice protection."
      panelDescription="Create a local demonstration profile to access voice analysis, live call protection, identity verification, and risk assessment."
    >
      <div>
        <div className="mb-5">
          <p className="font-mono text-[10.5px] font-medium tracking-[0.1em] text-et-cyan uppercase">
            Account Enrollment
          </p>
          <h2 className="mt-1.5 text-[25px] font-semibold tracking-[-0.025em] text-et-text">
            Create your account
          </h2>
          <p className="mt-1 text-[13px] text-et-text-secondary">
            All profile details remain local inside your browser.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <Input
            label="Full name"
            name="fullName"
            autoComplete="name"
            placeholder="e.g., Ananya Sharma"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
            }}
            leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
            error={errors.fullName}
          />

          <Input
            label="Work or personal email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
            error={errors.email}
          />

          <div>
            <Input
              label="Password"
              type="password"
              name="password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              allowPasswordToggle
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              error={errors.password}
            />
            {password.length > 0 && <PasswordStrengthMeter password={password} />}
          </div>

          <Input
            label="Confirm password"
            type="password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            allowPasswordToggle
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (errors.confirmPassword) {
                setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }
            }}
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
            error={errors.confirmPassword}
          />

          <div>
            <label className="flex cursor-pointer items-start gap-2 text-[12px] leading-snug text-et-text-secondary select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked);
                  if (errors.acceptedTerms) {
                    setErrors((prev) => ({ ...prev, acceptedTerms: undefined }));
                  }
                }}
                className="mt-0.5 h-3.5 w-3.5 rounded border-et-border bg-et-secondary accent-[#22D3EE]"
              />
              <span>
                I acknowledge the EchoTrace{' '}
                <span className="text-et-text underline decoration-et-border underline-offset-2">
                  Terms of Use
                </span>{' '}
                and{' '}
                <span className="text-et-text underline decoration-et-border underline-offset-2">
                  Privacy Notice
                </span>
                .
              </span>
            </label>
            {errors.acceptedTerms && (
              <p role="alert" className="mt-1 text-[12px] text-et-critical">
                {errors.acceptedTerms}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isScrambling}
            className={
              isScrambling
                ? 'mt-1 w-full font-mono text-[12px] tracking-[0.12em] uppercase tabular'
                : 'mt-1 w-full'
            }
            rightIcon={!isScrambling ? <ArrowRight className="h-4 w-4" /> : undefined}
          >
            {isScrambling ? scrambleLabel : 'Create Account'}
          </Button>
        </form>

        <p className="mt-5 text-center text-[13px] text-et-text-secondary">
          Already have an account?{' '}
          <Link to={ROUTES.login} className="font-medium text-et-cyan hover:text-et-sky">
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
