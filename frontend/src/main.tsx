import React from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import './styles.css';
import App from './App';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';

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
        <App />
      </AuthGate>
    </ErrorBoundary>
  </React.StrictMode>
);
