'use client';

import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected playback deck error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--kova-bg)] text-[var(--kova-text)] p-6">
          <div className="max-w-md w-full border border-[var(--kova-line)] bg-[var(--kova-surface)] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[var(--kova-signal-text)] font-mono text-xs uppercase tracking-[0.16em]">
              <AlertTriangle className="w-4 h-4" />
              <span>KOVA Hardware Fault</span>
            </div>
            <p className="text-sm text-[var(--kova-muted)]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono uppercase tracking-[0.12em] bg-[var(--kova-signal)] text-[#050505] font-semibold hover:brightness-110 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset Deck
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
