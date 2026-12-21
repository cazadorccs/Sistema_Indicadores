# ADR-0014: Operación por HTTP sin TLS para `sgdo.mippci.gob.ve`

**Fecha:** 2026-12-21  
**Estado:** Aceptado  
**Contexto institucional:** VSCC / MPPCI — SGDO-VSCC  
**Autores:** Equipo de Arquitectura e Ingeniería de Software  
**Relacionado:** [06_MANUAL_OPERACIONES_Y_CHECKLIST.md](../06_MANUAL_OPERACIONES_Y_CHECKLIST.md), [SEGURIDAD_ACCESOS.md](../SEGURIDAD_ACCESOS.md), [deploy/README.md](../../deploy/README.md)

---

## 1. Contexto y problema

El despliegue objetivo en el servidor `192.168.1.210` con dominio `sgdo.mippci.gob.ve` no cuenta con certificado SSL/TLS y el puerto 443 no está operativo. Con el comportamiento anterior (`NODE_ENV=production`), el backend emitía cookies `sgdo_session` y `sgdo_csrf` con atributo `Secure`, además de `Strict-Transport-Security` y `Cross-Origin-Opener-Policy`; sobre HTTP el navegador no envía cookies `Secure`, el login no persiste y la formalización responde `401` ("Se requiere el token temporal de formalización"). El usuario solicitó explícitamente omitir toda conexión a `https://sgdo.mippci.gob.ve` y operar el sistema por HTTP.

## 2. Decisión

1. El vhost nginx de `sgdo.mippci.gob.ve` escucha solo en el puerto 80, sin bloque `listen 443 ssl`, sin certificados y sin redirección a HTTPS.
2. Se agrega la variable de entorno `COOKIE_SECURE` (`true` | `false`; si se omite, modo automático en producción según `req.secure`). En este despliegue se define `COOKIE_SECURE="false"` para emitir cookies sin `Secure` y permitir sesión por HTTP.
3. `backend/app.ts` solo envía `Strict-Transport-Security` cuando la solicitud es HTTPS (`req.secure`), y omite `Cross-Origin-Opener-Policy` en producción sobre HTTP para evitar advertencias de origen no confiable. La CSP y las demás cabeceras se mantienen.
4. `CORS_ORIGINS` usa `http://sgdo.mippci.gob.ve,http://192.168.1.210`.
5. El script `deploy/scripts/install_server.sh`, el ejemplo `deploy/env/production.env.example` y la documentación de despliegue reflejan la operación solo HTTP.

## 3. Alternativas consideradas

| Alternativa | Pros | Contras | Motivo de descarte |
|---|---|---|---|
| Mantener HTTPS obligatorio con certificado autofirmado | Cifra el transporte | Los navegadores muestran advertencias; el usuario indicó que no hay certificado y pidió omitir HTTPS | No satisface la solicitud ni evita la fricción operativa |
| Redirigir HTTP→HTTPS | Fuerza transporte cifrado | Sin certificado válido el acceso queda inaccesible; causa el fallo actual de login | Contradice la instrucción explícita |
| Operar solo HTTP con `COOKIE_SECURE=false` (elegida) | El sistema queda accesible en `http://sgdo.mippci.gob.ve`; login y formalización funcionan | Credenciales y cookies viajan sin cifrar; navegador no ofrece contexto seguro para cámara Web/PWA | Aceptada explícitamente por el usuario con riesgo documentado |

## 4. Consecuencias

- **Positivas:** el acceso por `http://sgdo.mippci.gob.ve` funciona sin certificado; no hay redirecciones ni intentos de conexión a HTTPS; login, sesión y formalización persisten en HTTP.
- **Negativas / impacto:** contraseñas, tokens de sesión y cookies viajan en claro. La cámara Web en vivo (`getUserMedia`), el Service Worker PWA, `navigator.clipboard` y otras APIs de contexto seguro no estarán disponibles en el dominio HTTP (la foto puede cargarse desde archivo o cámara nativa del móvil).
- **Riesgos y mitigaciones:** exponer solo el puerto 80 en red institucional segmentada/VPN, no publicar el dominio a Internet, restringir SSH y firewall, no reutilizar contraseñas personales, mantener respaldos consistentes. Al obtener certificado, habilitar TLS en nginx, `COOKIE_SECURE="true"` y redirección HTTP→HTTPS; este ADR queda reemplazado por la decisión de activar TLS.

## 5. Contratos y compatibilidad

- Nueva variable opcional `COOKIE_SECURE`; si no está definida se conserva el comportamiento seguro previo en producción (Secure solo sobre HTTPS).
- `shouldUseSecureCookies(res)` en `backend/utils/cookies.ts` centraliza el atributo `Secure` para sesión, CSRF y limpieza de cookies.
- No cambian endpoints, esquema SQLite ni payloads.

## 6. Verificación

- `npx tsc --noEmit` sin errores.
- `npm test` con pruebas de cookie/CSRF; se agregan aserciones de atributo `Secure` y ausencia de HSTS en HTTP.
- `npm run quality-gate`, `npm run build` y `npm audit --omit=dev --audit-level=high`.
- En servidor: `curl -fsS http://sgdo.mippci.gob.ve/api/v1/health`, login con `Set-Cookie` sin `Secure`, `/api/v1/auth/session` `200`, ausencia de `Strict-Transport-Security` y de redirección a `https://`.

## 7. Rollback

Para volver a HTTPS: restaurar `deploy/nginx/sgdo.mippci.gob.ve.conf` con bloque 443 y certificado, cambiar `CORS_ORIGINS` a `https://sgdo.mippci.gob.ve`, definir `COOKIE_SECURE="true"` (o eliminarla para modo automático), reiniciar `sgdo-vscc` y recargar nginx. Las sesiones emitidas en HTTP deberán iniciarse de nuevo.
