# ADR-0015: Alta administrativa directa de funcionarios con invitación y contraseña provisional

**Fecha:** 2026-12-21  
**Estado:** Aceptado  
**Contexto institucional:** VSCC / MPPCI — SGDO-VSCC  
**Autores:** Equipo de Arquitectura e Ingeniería de Software  
**Relacionado:** [ADR-0005](ADR-0005-formalizacion-cuentas-precargadas.md), [ADR-0006](ADR-0006-registro-publico-con-aprobacion.md), [09_MANUAL_DE_ADMINISTRACION.md](../09_MANUAL_DE_ADMINISTRACION.md)

---

## 1. Contexto y problema

El panel **Gestión de Usuarios y Roles Institucionales** ofrecía el modal “Registrar Nuevo Funcionario en el SGDO-VSCC”, pero `handleSaveUser` solo agregaba el usuario a un estado local de React con un `id` calculado en el cliente (`USR-0NN`). No llamaba al backend: al recargar desaparecía y, al intentar asignarle contraseña con `POST /api/v1/admin/users/set-password`, el servidor respondía `Funcionario no encontrado`. El problema se agravaba porque el modal no tenía campo de contraseña y el botón de asignación manual se habilitaba desde 6 caracteres aunque el backend exige mínimo 10.

## 2. Decisión

1. Se agrega `POST /api/v1/admin/users` (y alias `/api/v1/admin/users` sin versión), protegido con `authenticateToken`, `csrfProtection` y `requireRoles('SUPER_ADMIN')`.
2. `SqliteStore.adminCreatePreloadedUser` valida ente (incluye entes adscritos y centrales/viceministerios), cédula normalizada, correo, teléfono, rol de sistema, rol RACI, estado, nivel de acceso y módulos permitidos; rechaza duplicados y solicitudes públicas pendientes del mismo correo/cédula.
3. La cuenta se crea siempre en `ACTIVO` + `PRECARGADO` (o el estado elegido si es válido), con invitación de formalización HMAC de un solo uso a 30 días. El código se devuelve una sola vez, se anexa al CSV local de invitaciones y nunca se guarda en claro en la base.
4. Opcionalmente acepta `initialPassword` (mínimo 10 caracteres, se rechazan credenciales históricas por defecto). Se cifra con `scrypt` y el funcionario deberá reemplazarla al completar la formalización (foto, cédula/teléfono si faltan y vinculación de dispositivo).
5. El modal “Registrar Nuevo Funcionario” ahora llama a la API, muestra el código de invitación generado, agrega el campo opcional de contraseña provisional y recarga el directorio desde el backend. La asignación manual de contraseña se mantiene en `POST /api/v1/admin/users/set-password`, con mínimo 10 caracteres.
6. Se audita el alta como `USER_CREATED_BY_ADMIN` y los rechazos como `USER_CREATE_BY_ADMIN_REJECTED`, sin incluir contraseñas en los detalles.

## 3. Alternativas consideradas

| Alternativa | Pros | Contras | Motivo de descarte |
|---|---|---|---|
| Mantener solo solicitud pública + aprobación | Flujo ya probado | No cubre altas directas requeridas por el administrador para entes centrales o funcionarios identificados por nómina | El panel ya ofrecía la acción; se conserva como vía complementaria |
| Eliminar el botón “Nuevo Usuario” | Evita confusión | No resuelve la necesidad operativa de alta directa | Se prefirió implementar el alta real |
| Endpoint administrativo con rol/permisos libres sin validación | Simple | Permitiría roles/módulos inválidos y escalamiento accidental | Validación estricta en servidor |
| Alta con contraseña obligatoria | Un solo paso | Contradice el modelo de formalización y obliga a distribuir credenciales | La contraseña provisional es opcional; la invitación sigue siendo la vía principal |

## 4. Consecuencias

- **Positivas:** el usuario creado persiste en SQLite, aparece en el directorio, puede recibir contraseña manual y puede formalizar por invitación o con la contraseña provisional. El flujo de creación queda auditado.
- **Negativas / impacto:** un `SUPER_ADMIN` puede crear cuentas con privilegios elevados; por eso la ruta exige rol exacto, CSRF y validación de entradas, y la identidad debe verificarse por nómina/canal institucional.
- **Riesgos y mitigaciones:** no se almacenan contraseñas en claro ni se devuelven hashes; las cuentas nacen `PRECARGADO` y deben formalizar con foto/dispositivo antes de operar; los duplicados y solicitudes pendientes se rechazan; toda alta queda en `audit_events`.

## 5. Contratos y compatibilidad

- Nueva ruta `POST /api/v1/admin/users`; sin cambios de esquema (reutiliza columnas de `usuarios_institucionales` y la invitación de `004_preloaded_formalization_invites`).
- `PublicUser` sigue excluyendo `passwordHash`, `passwordSalt`, `recovery_code` y tokens.
- El alta existente por solicitud/aprobación no cambia. El modal de creación deja de usar IDs locales.
- OpenAPI documenta el nuevo `post` bajo `/api/v1/admin/users`.

## 6. Verificación

- `tests/security/admin-user-creation.test.ts`: creación `PRECARGADO` con invitación verificable, contraseña provisional scrypt, rechazo de duplicados/solicitudes pendientes/roles/permisos inválidos, entes centrales, autorización `401`/`403`, respuesta `201` sin hashes y auditoría.
- `npx tsc --noEmit`
- `npm test` (159 pruebas / 30 suites)
- `npm run quality-gate`
- `npm run build`
- `npm audit --omit=dev --audit-level=high`

## 7. Rollback

Retirar la ruta `POST /admin/users` y revertir el modal al comportamiento anterior solo si se acepta volver a la limitación de no persistir altas directas. Las cuentas creadas por la vía administrativa son cuentas normales en `usuarios_institucionales`; no requieren migración de reversión.
