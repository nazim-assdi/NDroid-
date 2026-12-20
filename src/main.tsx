import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

function resolveApiBase(): string {
  const envBase = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env
    ?.VITE_API_BASE_URL?.trim() ?? '';
  try {
    const raw = localStorage.getItem('ndroid_state_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { preferences?: { apiBaseUrl?: unknown } };
      const saved = parsed.preferences?.apiBaseUrl;
      if (typeof saved === 'string' && saved.trim()) return saved.trim();
    }
  } catch { /* Use the build-time default when settings are unavailable. */ }
  return envBase;
}

if (typeof window !== 'undefined') {
  const originalFetch = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl = input instanceof Request ? input.url : String(input);
    if (!rawUrl.startsWith('/api/')) return originalFetch(input, init);
    const base = resolveApiBase().replace(/\\/+$/, '');
    return originalFetch(base ? `${base}${rawUrl}` : rawUrl, init);
  }) as typeof window.fetch;
}

createRoot(document.getElementById('root')!).render(<App />);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
