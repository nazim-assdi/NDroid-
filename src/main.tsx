import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';


class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('N-Droid failed to render:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="min-h-screen mica-shell grid place-items-center p-6 text-[#14181F] dark:text-[#F4F6F9]">
          <section className="max-w-xl w-full rounded-2xl border border-[#D4DAE2] dark:border-white/10 bg-white/90 dark:bg-[#252A31] p-6 shadow-xl">
            <h1 className="text-xl font-bold">N-Droid could not load</h1>
            <p className="mt-2 text-sm text-[#64748B] dark:text-[#AAB4C2]">
              The page started, but the app encountered a rendering error. Reload the page after checking that the Web and Windows build is up to date.
            </p>
            <pre className="mt-4 overflow-auto rounded-lg bg-black/5 dark:bg-black/30 p-3 text-xs whitespace-pre-wrap">{this.state.error.message}</pre>
            <button type="button" className="mt-4 rounded-lg bg-[#0067C0] px-4 py-2 text-sm font-semibold text-white" onClick={() => window.location.reload()}>
              Reload N-Droid
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
} else {
  document.body.innerHTML = '<main style="padding:32px;font:16px Segoe UI,system-ui">N-Droid could not find its application root element.</main>';
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // The app remains usable when service workers are unavailable.
    });
  });
}
