# 10 — Manual de Usuario (SGDO-VSCC)

**Fuentes verificadas:** `src/components/LoginModule.tsx`, `FormalizationModal.tsx`, `PreloadedFormalizationModal.tsx`, `RegistrationRequestModal.tsx`, `DataCaptureModule.tsx`, `EnteCaptureModule.tsx`, `CapturaWorkflowPanel.tsx`, `UserManagementPanel.tsx`, `src/utils/capturePermissions.ts`.

---

## 1. Inicio de sesión

1. Abrir `http://localhost:3000` (o URL institucional).
2. Ingresar identificación institucional y contraseña. El login no bloquea por dispositivo: puede ingresar desde cualquier equipo o navegador con su contraseña.
3. Si la cuenta viene de una **solicitud pública aprobada**, ingrese directamente con su cédula/correo y la contraseña que definió al solicitar el registro.
4. Si el administrador asignó una contraseña provisional a una cuenta `PRECARGADO`, ingrese con su cédula/correo y esa contraseña; el sistema abrirá la formalización para definir la contraseña definitiva y la foto.
5. Si la cuenta está `PRECARGADO` sin contraseña provisional, el sistema solicita el código de invitación de un solo uso y luego la formalización.
6. La sesión usa cookie `HttpOnly`; no hay credenciales por defecto.

## 2. Formación inicial (cuenta precargada)

1. Seleccionar ente y nombre en el selector público.
2. Ingresar código de invitación vigente.
3. Completar cédula (`V-`/`E-`), teléfono si falta, foto de perfil y la nueva contraseña.
4. La cuenta pasa a `ENROLADO`. El dispositivo no bloquea futuros inicios de sesión; puede ingresar con su contraseña desde cualquier equipo.

## 3. Captura de indicadores por ente

Ruta: **Formularios Oficiales / Captura → Planilla por Ente (SCIC)**.

El formulario muestra el calendario institucional (`America/Caracas`) y tres vistas:
- **Diaria (Hoy · 23:59):** indicadores con frecuencia `Diaria`; guardar borrador y enviar a revisión. Solo aplica a la fecha actual.
- **Semanal (Viernes):** disponible únicamente los viernes hasta las 23:59 (botón bloqueado el resto de días). Muestra indicadores `Semanal`, el resumen de valores diarios aprobados de la semana y, si es el último viernes del mes, el bloque **Mensual directo** para indicadores `Mensual`.
- **Mensual (Consolidado · solo lectura):** consulta del consolidado mensual con estado, advertencias, método de agregación, valor consolidado, fuentes, fórmula y hash. No es editable.

### Pasos del operador (`OPERADOR_ENTE`)
1. Entrar a la planilla del ente correspondiente.
2. Completar variables primarias y meta; el valor resultante se calcula automáticamente con la fórmula SCIC cuando aplica.
3. Pulsar **Borrador** para guardar sin enviar, o **Enviar a revisión** para bloquear edición y notificar al flujo RACI.
4. En el bloque **Mensual directo** (último viernes), usar **Borrador mensual** o **Enviar mensual a revisión**.
5. Consultar el estado en el panel **Flujo RACI de Aprobación**.

Estados visibles: `BORRADOR`, `EN_REVISION`, `OBSERVADO`, `CORREGIDO`, `APROBADO`.

## 4. Revisión y aprobación (`COORDINADOR_INDICADORES_ENTE`)

1. Abrir la **Bandeja de revisión** del panel RACI.
2. Abrir la captura `EN_REVISION` del ente.
3. Escribir comentario y pulsar **Observar y devolver**, o **Aprobar y cargar definitivamente**.
4. Si observa, el operador corrige (`CORREGIDO`) y reenvía.
5. Un usuario que capturó o envió la captura no puede aprobarla aunque sea coordinador.

## 5. Consulta de la máxima autoridad del ente (`AUTORIDAD_ENTE`)

- Consulta estado e historial de capturas de su ente en modo solo lectura.
- En la pestaña **Mensual** revisa el consolidado de solo lectura y sus advertencias.
- No edita indicadores ni aprueba capturas.

## 6. Auditoría y fiscalización (`AUDITOR_ENTE` / `AUDITOR_CONTRALOR`)

- Consulta historial de estados, capturas y verificaciones de cadena (`/api/v1/audit/verify`).
- Puede revisar el panel de auditoría y exportar registros según permisos de UI.

## 7. Ministro y Máxima Autoridad global

- Acceso a tableros C-Level y refrendo semanal (`MINISTRO`).
- Puede consultar auditoría y sellos históricos.
- No captura ni administra usuarios.

## 8. Mensajes y errores frecuentes

| Mensaje / situación | Causa | Resolución |
|---|---|---|
| “Acceso denegado: El rol ... no posee los privilegios requeridos” | RBAC insuficiente | Solicitar rol/permiso al administrador |
| “La captura semanal solo está habilitada los viernes hasta las 23:59” | Ventana de calendario | Capturar el viernes correspondiente |
| “No se permiten capturas diarias con fecha futura” / “ventana ... cerró” | Fecha fuera de ventana diaria | Usar fecha actual dentro del horario |
| “Solo está habilitada el último viernes del mes” | Ventana mensual directa | Esperar último viernes o usar pestaña Mensual de solo lectura |
| “Separación de funciones: el operador que capturó ... no puede revisarla” | Autoaprobación | Otro coordinador del ente debe aprobar/observar |
| “La captura ... EN_REVISION y no admite edición” | En revisión | Esperar aprobación u observación del coordinador |
| “La captura ya fue APROBADA ... No admite modificaciones” | Carga definitiva inmutable | Documentar corrección por procedimiento administrativo/observación futura |
| “No posee roles RACI ni privilegios de consulta sobre el ente” | Consulta a ente ajeno | Solicitar rol RACI en el ente |
| “La sesión no es válida / expirada” | Sesión revocada o vencida | Iniciar sesión nuevamente |
| "Dispositivo no autorizado" (código anterior) | Ya no aplica | El dispositivo no bloquea el login; verificar contraseña y estado de la cuenta |
| “La recuperación automática está temporalmente deshabilitada” | Sin canal OTP seguro | Contactar al administrador institucional |

## 9. Referencias
- [09_MANUAL_DE_ADMINISTRACION.md](09_MANUAL_DE_ADMINISTRACION.md) · [02_ARQUITECTURA_Y_FLUJO_USUARIO.md](02_ARQUITECTURA_Y_FLUJO_USUARIO.md) · [manuals/MANUAL_OPERADOR.md](manuals/MANUAL_OPERADOR.md)
