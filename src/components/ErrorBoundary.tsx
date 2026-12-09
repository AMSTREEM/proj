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
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#0B0C0E] px-6">
          <div className="max-w-md w-full border border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#121417] rounded-xl p-6 space-y-4">
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Workspace Recovery
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              A workspace operation encountered an error. Reload to restore your session safely.
            </p>
            <p className="text-xs font-mono text-red-600 dark:text-red-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 hover:opacity-90 transition-opacity"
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
