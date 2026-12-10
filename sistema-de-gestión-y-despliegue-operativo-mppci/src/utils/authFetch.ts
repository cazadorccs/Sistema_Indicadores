/**
 * Adjunta el token CSRF de doble envío a las llamadas internas /api/*.
 * La sesión viaja en una cookie HttpOnly y no es accesible desde JavaScript.
 */
export function installAuthFetch(): void {
  if (typeof window === 'undefined') return;
  if ((window as any).__sgdoAuthFetchInstalled) return;

  const originalFetch = window.fetch.bind(window);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof Request
          ? input.url
          : String(input);

    if (!url.startsWith('/api/')) {
      return originalFetch(input, init);
    }

    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const headers = new Headers(
      init?.headers || (input instanceof Request ? input.headers : undefined)
    );

    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const csrf = document.cookie
        .split(';')
        .map(part => part.trim())
        .find(part => part.startsWith('sgdo_csrf='));

      if (csrf && !headers.has('X-CSRF-Token')) {
        headers.set('X-CSRF-Token', decodeURIComponent(csrf.slice('sgdo_csrf='.length)));
      }
    }

    return originalFetch(input, {
      ...init,
      headers,
      credentials: 'same-origin'
    });
  };

  (window as any).__sgdoAuthFetchInstalled = true;
}
