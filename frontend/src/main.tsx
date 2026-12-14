import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import './styles.css';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';

const App = lazy(() => import('./App'));

// Register PWA Service Worker only on non-native web production builds
if ('serviceWorker' in navigator && !Capacitor.isNativePlatform()) {
  window.addEventListener('load', () => {
    if (import.meta.env.PROD) {
      const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
      navigator.serviceWorker.register(`${baseUrl}sw.js`, { scope: baseUrl }).catch((err) => {
        console.warn('PWA service worker registration failed:', err);
      });
    } else {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => void reg.unregister());
      });
      if ('caches' in window) {
        caches.keys().then((keys) => keys.forEach((key) => void caches.delete(key)));
      }
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthGate>
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-xs text-zinc-500">Memuat workspace ApplyFlow...</div>}>
          <App />
        </Suspense>
      </AuthGate>
    </ErrorBoundary>
  </React.StrictMode>
);
