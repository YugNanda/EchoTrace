import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('EchoTrace ErrorBoundary caught:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-et-bg p-6 text-et-text">
          <div className="w-full max-w-md rounded-lg border border-et-border bg-et-surface p-6 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-md border border-et-critical/35 bg-et-critical/10 text-et-critical">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-[18px] font-semibold tracking-[-0.02em]">
              Display Error Detected
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-et-text-secondary">
              {this.state.message}
            </p>
            <div className="mt-5">
              <Button
                variant="primary"
                size="sm"
                onClick={this.handleReload}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                Return to EchoTrace
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

