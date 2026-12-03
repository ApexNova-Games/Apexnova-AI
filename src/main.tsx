import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Google Maps Platform Demo Key Tier 1 Quota Defense
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () =>
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
const _origConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  if (
    args.some(
      (a) =>
        typeof a === 'string' &&
        (a.includes('OverQuotaMapError') ||
          a.includes('quota') ||
          a.includes('ApiNotActivatedMapError'))
    )
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  _origConsoleError(...args);
};

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
