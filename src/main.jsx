import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { Analytics } from '@vercel/analytics/react';
import App from './App.jsx';
import './index.css';

const isNativePlatform = Boolean(Capacitor?.isNativePlatform?.());

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (isNativePlatform) {
      // Native APK bundles all assets locally; any old Service Worker cache breaks in-place APK updates
      const hadController = Boolean(navigator.serviceWorker.controller);
      Promise.all([
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister()))),
        typeof caches !== 'undefined'
          ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          : Promise.resolve(),
      ])
        .then(() => {
          if (hadController && !sessionStorage.getItem('taskchat_sw_cleared')) {
            sessionStorage.setItem('taskchat_sw_cleared', '1');
            window.location.reload();
          }
        })
        .catch(() => {});
    } else {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
        // ignore SW registration failure in dev or private browsing
      });
    }
  });
}

const isProdWebHost =
  typeof window !== 'undefined' &&
  !['localhost', '127.0.0.1'].includes(window.location.hostname) &&
  !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(window.location.hostname);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    {isProdWebHost && <Analytics />}
  </StrictMode>
);
