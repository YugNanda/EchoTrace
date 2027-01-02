import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { LanguageProvider } from '@/hooks/useLanguage';
import { ThemeProvider } from '@/hooks/useTheme';
import { ToastProvider } from '@/hooks/useToast';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { SignupPage } from '@/pages/SignupPage';
import { ProfileSettingsPage } from '@/pages/ProfileSettingsPage';
import { OverviewPage } from '@/pages/app/OverviewPage';
import { VoiceAnalysisPage } from '@/pages/app/VoiceAnalysisPage';
import { LiveProtectionPage } from '@/pages/app/LiveProtectionPage';
import { IdentityVerificationPage } from '@/pages/app/IdentityVerificationPage';
import { RiskAssessmentPage } from '@/pages/app/RiskAssessmentPage';
import { VoiceprintVaultPage } from '@/pages/app/VoiceprintVaultPage';
import { IncidentReportsPage } from '@/pages/app/IncidentReportsPage';
import { CyberCellPage } from '@/pages/app/CyberCellPage';
import { EmergencySupportPage } from '@/pages/app/EmergencySupportPage';
import { ROUTES } from '@/constants';

function PageTransition({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to={ROUTES.login} replace />;
  }
  return <>{children}</>;
}

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route
          path={ROUTES.home}
          element={
            <PageTransition>
              <LandingPage />
            </PageTransition>
          }
        />
        <Route
          path={ROUTES.login}
          element={
            <PageTransition>
              <LoginPage />
            </PageTransition>
          }
        />
        <Route
          path={ROUTES.signup}
          element={
            <PageTransition>
              <SignupPage />
            </PageTransition>
          }
        />

        {/* Core Authenticated EchoTrace Workspace (Phases 2 & 3) */}
        <Route
          path={ROUTES.overview}
          element={
            <ProtectedRoute>
              <PageTransition>
                <OverviewPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.voiceAnalysis}
          element={
            <ProtectedRoute>
              <PageTransition>
                <VoiceAnalysisPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.liveProtection}
          element={
            <ProtectedRoute>
              <PageTransition>
                <LiveProtectionPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.identityVerification}
          element={
            <ProtectedRoute>
              <PageTransition>
                <IdentityVerificationPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.riskAssessment}
          element={
            <ProtectedRoute>
              <PageTransition>
                <RiskAssessmentPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.voiceprintVault}
          element={
            <ProtectedRoute>
              <PageTransition>
                <VoiceprintVaultPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.incidentReports}
          element={
            <ProtectedRoute>
              <PageTransition>
                <IncidentReportsPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.cyberCell}
          element={
            <ProtectedRoute>
              <PageTransition>
                <CyberCellPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.emergencySupport}
          element={
            <ProtectedRoute>
              <PageTransition>
                <EmergencySupportPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route
          path={ROUTES.profile}
          element={
            <ProtectedRoute>
              <PageTransition>
                <ProfileSettingsPage />
              </PageTransition>
            </ProtectedRoute>
          }
        />
        <Route path={ROUTES.profileAlias} element={<Navigate to={ROUTES.profile} replace />} />
        <Route path="/app" element={<Navigate to={ROUTES.overview} replace />} />
        <Route path="*" element={<Navigate to={ROUTES.home} replace />} />
      </Routes>
    </AnimatePresence>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>
              <ToastProvider>
                <BrowserRouter>
                  <AnimatedRoutes />
                </BrowserRouter>
              </ToastProvider>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
