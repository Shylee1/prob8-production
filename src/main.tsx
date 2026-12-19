import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { reportClientErrorTelemetry } from './components/ErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (evt) => {
    reportClientErrorTelemetry(evt.message || 'Unhandled window error', evt.error?.stack);
  });
  window.addEventListener('unhandledrejection', (evt) => {
    const reason = evt.reason instanceof Error ? evt.reason : new Error(String(evt.reason || 'Unhandled promise rejection'));
    reportClientErrorTelemetry(reason.message, reason.stack);
  });
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisterError() {
      // Ignore SW registration restriction in sandboxed iframes
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
