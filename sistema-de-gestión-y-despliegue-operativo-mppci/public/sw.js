// =========================================================================
// SERVICE WORKER SOBERANO PWA — SGDO-VSCC (OFFLINE-FIRST DESIGN)
// Conformidad: Principio I de la Guía Maestra de Ingeniería Institucional
// =========================================================================
//
// NOTA IMPORTANTE:
// Este Service Worker está pensado para PRODUCCIÓN. En desarrollo (Vite)
// interceptar módulos TSX/HMR provoca ERR_FAILED, por lo que `src/main.tsx`
// solo registra el SW cuando `import.meta.env.PROD` es verdadero y, en dev,
// desregistra cualquier SW existente.
//
// Aun así, el handler de `fetch` es defensivo: ignora esquemas que Cache API
// no soporta (chrome-extension:, etc.), métodos distintos de GET y recursos
// de desarrollo.

const CACHE_NAME_STATIC = 'sgdo-static-v4';

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logos/LOGOTIPO VSCC_V1-VSCC.png'
];

// Recursos que nunca deben pasar por la caché del SW
const IGNORED_PATTERNS = [
  /@vite\/client/,
  /@react-refresh/,
  /^\/src\//,
  /^\/@fs\//,
  /^\/@vite\//,
  /^\/docs(\/|$)/,
  /\.tsx?$/,
  /\.jsx?$/,
  /\.vue$/,
  /\.svelte$/,
  /\.map$/,
  /^\/node_modules\//
];

function isSupportedScheme(url) {
  return url.protocol === 'http:' || url.protocol === 'https:';
}

function shouldIgnoreRequest(url) {
  if (!isSupportedScheme(url)) return true;
  if (IGNORED_PATTERNS.some((pattern) => pattern.test(url.pathname))) return true;
  if (IGNORED_PATTERNS.some((pattern) => pattern.test(url.href))) return true;
  return false;
}

// Escritura defensiva: Cache API lanza si el esquema o la respuesta no son válidos
async function safeCachePut(request, response) {
  try {
    const cache = await caches.open(CACHE_NAME_STATIC);
    await cache.put(request, response);
  } catch (err) {
    // No es un error crítico: simplemente no se cachea este recurso.
    console.debug('[SW] Recurso no cacheable:', request.url, err && err.message);
  }
}

// Instalación: precacheo del shell soberano
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME_STATIC)
      .then((cache) => {
        console.log('[SW] Pre-cacheando App Shell soberano...');
        return cache.addAll(STATIC_ASSETS).catch((err) => {
          console.warn('[SW] Aviso al precachear algunos recursos:', err);
        });
      })
      .then(() => self.skipWaiting())
  );
});

// Activación: limpieza de cachés antiguos
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME_STATIC) {
              console.log('[SW] Eliminando caché obsoleto:', key);
              return caches.delete(key);
            }
            return undefined;
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Intercepción de peticiones
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Solo GET
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Esquemas no soportados (chrome-extension:, data:, blob:, etc.)
  // y recursos de desarrollo: dejar pasar sin interceptar.
  if (shouldIgnoreRequest(url)) return;

  // API: siempre red. Nunca se cachean datos autenticados.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request));
    return;
  }

  // Estáticos: CacheFirst con revalidación en segundo plano
  event.respondWith(
    caches
      .match(request)
      .then((cachedResponse) => {
        if (cachedResponse) {
          fetch(request)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                safeCachePut(request, networkResponse);
              }
            })
            .catch(() => {});
          return cachedResponse;
        }

        return fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              safeCachePut(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(async () => {
            const accept = request.headers.get('accept') || '';
            if (accept.includes('text/html')) {
              const shell = await caches.match('/index.html');
              if (shell) return shell;
            }
            return Response.error();
          });
      })
      .catch(() => Response.error())
  );
});
