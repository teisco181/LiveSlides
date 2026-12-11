import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Er is een onbekende fout opgetreden.';
    try {
      const parsed = JSON.parse(readable);
      if (parsed && parsed.error) {
        readable = `Databasefout (${parsed.operationType || 'operatie'}): ${parsed.error}`;
      }
    } catch {
      // plain error text
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400 mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Er ging iets mis</h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-5 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.history.pushState({}, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 dark:bg-sky-600 text-white text-sm font-semibold rounded-xl hover:bg-slate-800 dark:hover:bg-sky-700 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Terug naar startscherm
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
