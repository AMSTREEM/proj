import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] px-6">
          <div className="max-w-md w-full border border-[var(--border-default)] bg-[var(--bg-surface)] rounded-none p-6 space-y-4">
            <h1 className="font-display text-2xl font-normal tracking-tight text-[var(--text-primary)]">
              Workspace Recovery
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              A workspace operation encountered an error. Reload to restore your session safely.
            </p>
            <p className="text-xs font-mono text-[var(--semantic-danger)] break-words rounded-none bg-[var(--bg-sunken)] p-3 border border-[var(--border-subtle)]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 font-mono text-xs font-medium rounded-[2px] bg-[var(--accent-primary)] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] transition-colors"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
