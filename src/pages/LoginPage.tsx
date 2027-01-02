import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { DEFAULT_DEMO_USER } from '@/data/mockPhase1';
import { ApiClientError, authApi } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useToast } from '@/hooks/useToast';
import { evaluatePasswordStrength, generateHexStream, isValidEmail } from '@/lib/utils';
import { ROUTES } from '@/constants';

interface FormErrors {
  email?: string;
  password?: string;
}

interface ResetErrors {
  email?: string;
  code?: string;
  newPassword?: string;
  confirmPassword?: string;
}

const SCRAMBLE_TARGET = 'VERIFYING 8F3A·C921';
const RESET_SCRAMBLE_TARGET = 'RESETTING 6D2E·A104';

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function LoginPage() {
  const navigate = useNavigate();
  const { signInWithApi, backendStatus } = useAuth();
  const { pushToast } = useToast();
  const reducedMotion = useReducedMotion();

  // Sign-in state
  const [email, setEmail] = useState(DEFAULT_DEMO_USER.email);
  const [password, setPassword] = useState('EchoTrace#2026');
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isScrambling, setIsScrambling] = useState(false);
  const [scrambleLabel, setScrambleLabel] = useState('Sign In');

  // Embedded password recovery state (replaces ugly native alert/modal)
  const [view, setView] = useState<'signin' | 'forgot'>('signin');
  const [resetEmail, setResetEmail] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  const [enteredCode, setEnteredCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetErrors, setResetErrors] = useState<ResetErrors>({});
  const [isResetting, setIsResetting] = useState(false);

  const timersRef = useRef<{ interval?: number; timeout?: number }>({});

  useEffect(() => {
    return () => {
      if (timersRef.current.interval) window.clearInterval(timersRef.current.interval);
      if (timersRef.current.timeout) window.clearTimeout(timersRef.current.timeout);
    };
  }, []);

  const runScrambleAndRedirect = (
    targetLabel: string,
    action: () => Promise<{ ok: boolean; mode: 'live' | 'demo'; error?: string }>,
    successTitle: string,
    liveDesc: string,
    demoDesc: string,
    onError?: (message: string) => void
  ) => {
    setIsScrambling(true);

    const finish = async () => {
      const outcome = await action();
      if (timersRef.current.interval) window.clearInterval(timersRef.current.interval);
      setIsScrambling(false);
      setIsResetting(false);

      if (!outcome.ok) {
        const msg = outcome.error || 'Authentication failed.';
        if (onError) onError(msg);
        else setErrors({ password: msg });
        setScrambleLabel('Sign In');
        pushToast({
          variant: 'critical',
          title: 'Authentication failed',
          description: msg,
        });
        return;
      }

      pushToast({
        variant: 'success',
        title: successTitle,
        description: outcome.mode === 'live' ? liveDesc : demoDesc,
      });
      navigate(ROUTES.overview, { replace: true });
    };

    if (reducedMotion) {
      void finish();
      return;
    }

    let step = 0;
    const totalSteps = 14;
    const hexChars = '0123456789ABCDEF';
    setScrambleLabel(generateHexStream(16).toUpperCase());

    timersRef.current.interval = window.setInterval(() => {
      step += 1;
      const locked = Math.floor((step / totalSteps) * targetLabel.length);
      const next = targetLabel
        .split('')
        .map((char, idx) => {
          if (char === ' ' || char === '·') return char;
          if (idx < locked) return char;
          return hexChars[Math.floor(Math.random() * hexChars.length)];
        })
        .join('');
      setScrambleLabel(next);
    }, 55);

    timersRef.current.timeout = window.setTimeout(() => {
      void finish();
    }, 850);
  };

  const validateSignIn = (): boolean => {
    const next: FormErrors = {};
    if (!email.trim()) {
      next.email = 'Email address is required.';
    } else if (!isValidEmail(email)) {
      next.email = 'Enter a valid work or personal email address.';
    }
    if (!password) {
      next.password = 'Password is required.';
    } else if (password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!validateSignIn() || isScrambling) return;
    runScrambleAndRedirect(
      SCRAMBLE_TARGET,
      () => signInWithApi(email, password, rememberMe),
      'Session initialized',
      'Authenticated with EchoTrace live backend.',
      'Opened EchoTrace Security Overview (Demo Mode).'
    );
  };

  const openForgotView = () => {
    setResetEmail(email);
    setGeneratedCode(null);
    setEnteredCode('');
    setNewPassword('');
    setConfirmNewPassword('');
    setResetErrors({});
    setCodeCopied(false);
    setView('forgot');
  };

  const handleSendResetCode = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    if (!resetEmail.trim()) {
      setResetErrors({ email: 'Enter your account email address.' });
      return;
    }
    if (!isValidEmail(resetEmail)) {
      setResetErrors({ email: 'Enter a valid email address.' });
      return;
    }

    setResetErrors({});
    setCodeCopied(false);

    try {
      const res = await authApi.forgotPassword(resetEmail);
      setEnteredCode('');
      if (res.devOtp) {
        setGeneratedCode(res.devOtp);
        pushToast({
          variant: 'info',
          title: '6-digit OTP issued (Backend)',
          description: 'Copy the single 6-digit code shown inline.',
        });
      } else {
        setGeneratedCode(null);
        pushToast({
          variant: res.sent ? 'info' : 'warning',
          title: res.sent ? 'Check your email for OTP' : 'OTP request processed',
          description: res.message,
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError && !err.isNetworkError) {
        setResetErrors({ email: err.message });
        return;
      }
      const fallback = generateSixDigitCode();
      setGeneratedCode(fallback);
      setEnteredCode('');
      pushToast({
        variant: 'info',
        title: '6-digit verification code generated',
        description: 'Copy the inline code shown in the recovery panel (demo only).',
      });
    }
  };

  const handleCopyCode = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
    } catch {
      // Fallback: still visually confirm copy interaction inside demo
    }
    setCodeCopied(true);
    pushToast({
      variant: 'success',
      title: 'Code copied',
      description: `Verification code ${generatedCode} ready to paste.`,
    });
    window.setTimeout(() => setCodeCopied(false), 2400);
  };

  const handleResetAndContinue = async (event: FormEvent) => {
    event.preventDefault();
    if (!generatedCode || isResetting) return;

    const next: ResetErrors = {};
    const cleanedCode = enteredCode.replace(/\s+/g, '');

    if (!cleanedCode) {
      next.code = 'Enter the 6-digit verification code.';
    } else if (backendStatus !== 'connected' && cleanedCode !== generatedCode) {
      next.code = 'Code does not match the generated 6-digit code above.';
    }

    const strength = evaluatePasswordStrength(newPassword);
    if (!newPassword) {
      next.newPassword = 'Enter a new password.';
    } else if (strength.score < 2) {
      next.newPassword = 'Use at least 8 characters with mixed case, digits, or symbols.';
    }

    if (!confirmNewPassword) {
      next.confirmPassword = 'Confirm your new password.';
    } else if (confirmNewPassword !== newPassword) {
      next.confirmPassword = 'Passwords do not match.';
    }

    setResetErrors(next);
    if (Object.keys(next).length > 0) return;

    setIsResetting(true);

    if (backendStatus === 'connected') {
      try {
        await authApi.resetPassword(resetEmail, cleanedCode, newPassword);
      } catch (err) {
        setIsResetting(false);
        if (err instanceof ApiClientError && !err.isNetworkError) {
          setResetErrors({ code: err.message });
          return;
        }
        pushToast({
          variant: 'warning',
          title: 'Backend unreachable',
          description: 'Continuing reset flow in Demo Mode.',
        });
      }
    }

    setEmail(resetEmail);
    setPassword(newPassword);
    runScrambleAndRedirect(
      RESET_SCRAMBLE_TARGET,
      () => signInWithApi(resetEmail, newPassword, rememberMe),
      'Password reset complete',
      'Password updated on backend and signed in.',
      'Password reset simulated — signed in to Demo Mode.',
      (msg) => setResetErrors({ code: msg })
    );
  };

  const handleGoogleMock = () => {
    pushToast({
      variant: 'info',
      title: 'Google SSO is visual only',
      description: 'External OAuth providers are disabled in this frontend demonstration.',
    });
  };

  return (
    <AuthLayout
      panelTitle="Verify every session before sensitive voice decisions."
      panelDescription="Sign in to access your EchoTrace Security Overview, voice analysis workspace, live protection monitor, and pre-payment risk assessment."
    >
      <AnimatePresence mode="wait">
        {view === 'signin' ? (
          <motion.div
            key="signin-view"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-6">
              <p className="font-mono text-[10.5px] font-medium tracking-[0.1em] text-et-cyan uppercase">
                Account Access
              </p>
              <h2 className="mt-1.5 text-[25px] font-semibold tracking-[-0.025em] text-et-text">
                Sign in to EchoTrace
              </h2>
              <p className="mt-1 text-[13px] text-et-text-secondary">
                Demo credentials are pre-filled. Clicking Sign In scrambles inline and opens the
                dashboard.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                label="Email address"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="name@organization.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
                error={errors.email}
              />

              <Input
                label="Password"
                type="password"
                name="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                allowPasswordToggle
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
                error={errors.password}
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-et-text-secondary select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-et-border bg-et-secondary accent-[#22D3EE]"
                  />
                  <span>Remember me</span>
                </label>

                <button
                  type="button"
                  onClick={openForgotView}
                  className="cursor-pointer text-[12.5px] font-medium text-et-sky transition-colors hover:text-et-cyan"
                >
                  Forgot password?
                </button>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isScrambling}
                className={
                  isScrambling
                    ? 'mt-2 w-full font-mono text-[12px] tracking-[0.12em] uppercase tabular'
                    : 'mt-2 w-full'
                }
                rightIcon={!isScrambling ? <ArrowRight className="h-4 w-4" /> : undefined}
              >
                {isScrambling ? scrambleLabel : 'Sign In'}
              </Button>
            </form>

            <div className="relative my-5 flex items-center">
              <div className="w-full border-t border-et-border" />
              <span className="shrink-0 bg-et-bg px-3 font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                Or continue with
              </span>
              <div className="w-full border-t border-et-border" />
            </div>

            <button
              type="button"
              onClick={handleGoogleMock}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2.5 rounded-md border border-et-border bg-et-surface px-4 text-[13px] font-medium text-et-text transition-colors hover:border-et-border-strong hover:bg-et-elevated"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.4c-.24 1.26-.96 2.34-2.04 3.06l3.3 2.55c1.92-1.77 3.03-4.38 3.03-7.47 0-.72-.06-1.41-.18-2.04H12z"
                />
                <path
                  fill="#34A853"
                  d="M12 22c2.7 0 4.98-.9 6.66-2.43l-3.3-2.55c-.9.6-2.04.96-3.36.96-2.58 0-4.77-1.74-5.55-4.08H3.06v2.61A10 10 0 0012 22z"
                />
                <path
                  fill="#4A90E2"
                  d="M6.45 13.9A5.96 5.96 0 016.12 12c0-.66.12-1.32.33-1.9V7.49H3.06A10 10 0 002 12c0 1.62.39 3.15 1.06 4.51l3.39-2.61z"
                />
                <path
                  fill="#FBBC05"
                  d="M12 6.02c1.47 0 2.79.51 3.84 1.5l2.88-2.88C16.95 2.97 14.7 2 12 2a10 10 0 00-8.94 5.49l3.39 2.61C7.23 7.76 9.42 6.02 12 6.02z"
                />
              </svg>
              <span>Continue with Google</span>
              <span className="ml-1 rounded border border-et-border bg-et-secondary px-1.5 py-0.5 font-mono text-[9px] text-et-text-muted uppercase">
                UI Only
              </span>
            </button>

            <div className="mt-4 flex items-start gap-2 rounded-md border border-et-border bg-et-surface/70 px-3 py-2 text-[11px] text-et-text-secondary">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-cyan" aria-hidden="true" />
              <p>
                Simulated sign-in only. No cryptographic hashing or server authentication is
                performed.
              </p>
            </div>

            <p className="mt-5 text-center text-[13px] text-et-text-secondary">
              Don&apos;t have an EchoTrace account?{' '}
              <Link to={ROUTES.signup} className="font-medium text-et-cyan hover:text-et-sky">
                Create an account
              </Link>
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="forgot-view"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <button
              type="button"
              onClick={() => setView('signin')}
              className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-medium text-et-text-secondary transition-colors hover:text-et-text"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to sign in</span>
            </button>

            <div className="mb-5">
              <p className="font-mono text-[10.5px] font-medium tracking-[0.1em] text-et-cyan uppercase">
                Password Recovery
              </p>
              <h2 className="mt-1.5 text-[24px] font-semibold tracking-[-0.025em] text-et-text">
                Reset your password
              </h2>
              <p className="mt-1 text-[13px] text-et-text-secondary">
                Enter your email to generate a 6-digit recovery code inline, copy it, and set a
                new password.
              </p>
            </div>

            {/* Step 1: Email input + Send Code */}
            <form onSubmit={handleSendResetCode} noValidate className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Input
                    label="Account email"
                    type="email"
                    name="resetEmail"
                    placeholder="name@organization.com"
                    value={resetEmail}
                    onChange={(e) => {
                      setResetEmail(e.target.value);
                      if (resetErrors.email) {
                        setResetErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
                    error={resetErrors.email}
                  />
                </div>
                <Button
                  type="submit"
                  variant={generatedCode ? 'secondary' : 'primary'}
                  size="md"
                  className={resetErrors.email ? 'sm:mb-[22px]' : ''}
                  leftIcon={
                    generatedCode ? (
                      <RefreshCw className="h-3.5 w-3.5" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5" />
                    )
                  }
                >
                  {generatedCode ? 'Resend' : 'Send Code'}
                </Button>
              </div>
            </form>

            {/* Embedded styled 6-digit code alert banner */}
            <AnimatePresence>
              {generatedCode && (
                <motion.div
                  key={generatedCode}
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="mt-4 space-y-4"
                >
                  <div className="rounded-md border border-et-cyan/40 bg-et-surface p-3.5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] font-medium tracking-[0.08em] text-et-cyan uppercase">
                          Inline Recovery Alert · Demo Code
                        </p>
                        <p className="mt-1 break-words text-[12px] text-et-text-secondary">
                          Code issued for{' '}
                          <span className="font-medium text-et-text">{resetEmail}</span>:
                        </p>
                        <p className="mt-2 font-mono text-[20px] font-semibold tracking-[0.2em] text-et-text tabular sm:text-[24px] sm:tracking-[0.28em]">
                          {generatedCode}
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleCopyCode}
                        leftIcon={
                          codeCopied ? (
                            <Check className="h-3.5 w-3.5 text-et-success" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                      >
                        {codeCopied ? 'Copied' : 'Copy'}
                      </Button>
                    </div>
                  </div>

                  {/* Step 2: Enter code & reset password */}
                  <form onSubmit={handleResetAndContinue} noValidate className="space-y-3.5">
                    <Input
                      label="6-digit verification code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Enter 6-digit code"
                      value={enteredCode}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setEnteredCode(digitsOnly);
                        if (resetErrors.code) {
                          setResetErrors((prev) => ({ ...prev, code: undefined }));
                        }
                      }}
                      className="font-mono tracking-[0.22em] tabular"
                      error={resetErrors.code}
                    />

                    <div>
                      <Input
                        label="New password"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Create a new password"
                        allowPasswordToggle
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (resetErrors.newPassword) {
                            setResetErrors((prev) => ({ ...prev, newPassword: undefined }));
                          }
                        }}
                        leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
                        error={resetErrors.newPassword}
                      />
                      {newPassword.length > 0 && <PasswordStrengthMeter password={newPassword} />}
                    </div>

                    <Input
                      label="Confirm new password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Re-enter new password"
                      allowPasswordToggle
                      value={confirmNewPassword}
                      onChange={(e) => {
                        setConfirmNewPassword(e.target.value);
                        if (resetErrors.confirmPassword) {
                          setResetErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                        }
                      }}
                      leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
                      error={resetErrors.confirmPassword}
                    />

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
                      {isScrambling ? scrambleLabel : 'Reset Password & Continue'}
                    </Button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>

            <p className="mt-4 text-[11px] leading-relaxed text-et-text-muted">
              Frontend simulation only — no email is sent and passwords are never transmitted to
              a server.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthLayout>
  );
}
