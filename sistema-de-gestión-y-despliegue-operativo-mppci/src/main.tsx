import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installAuthFetch } from './utils/authFetch';

installAuthFetch();

// Registro de Service Worker PWA Soberano (Offline-First)
// En desarrollo el SW rompe Vite (HMR, módulos TSX) y provoca ERR_FAILED,
// por lo que solo se registra en producción. En dev se desregistra si existiera.
const isDev = import.meta.env.DEV;

if ('serviceWorker' in navigator) {
  if (isDev) {
    window.addEventListener('load', async () => {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        if (registrations.length > 0) {
          await Promise.all(registrations.map((r) => r.unregister()));
          const keys = await caches.keys();
          await Promise.all(
            keys.filter((k) => k.startsWith('sgdo-')).map((k) => caches.delete(k))
          );
          console.info('[PWA] Service Worker desregistrado en desarrollo (evita bloquear Vite).');
        }
      } catch (err) {
        console.warn('[PWA] No fue posible desregistrar el Service Worker:', err);
      }
    });
  } else if (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js')
        .then((registration) => {
          console.log('[PWA] Service Worker registrado con éxito. Ámbito:', registration.scope);
        })
        .catch((err) => {
          console.warn('[PWA] Fallo al registrar Service Worker:', err);
        });
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
