# Índice y Gobernanza Documental — SGDO-VSCC

**Sistema:** Sistema de Indicadores y Despliegue Operativo (SGDO - VSCC / MPPCI)  
**Institución:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) / Ministerio del Poder Popular para la Comunicación y la Información (MPPCI)  
**Idioma:** Español institucional  
**Última actualización:** 2026-12-18  
**Puerta de entrada:** este documento. Ningún otro documento debe duplicar su función de índice.

---

## 1. Organización en cuatro roles documentales

### 1.1 Constitución (qué es y por qué existe)
| Documento | Rol | Fuente de verdad |
|---|---|---|
| [README.md](../README.md) | Presentación, puesta en marcha y seguridad resumida | `package.json`, código y docs |
| [PRD.md](PRD.md) | Producto, usuarios y propuesta de valor | Código y operación actual |
| [01_ESPECIFICACION_REQUISITOS_SRS.md](01_ESPECIFICACION_REQUISITOS_SRS.md) | Requisitos funcionales y no funcionales | Rutas, pruebas y UI |
| [INVENTARIO_PROMPTS_CLAVE.md](INVENTARIO_PROMPTS_CLAVE.md) | Directivas de gobernanza para iteraciones asistidas por IA | `AGENTS.md`, este corpus |

### 1.2 Mapa (cómo está construido)
| Documento | Rol | Fuente de verdad |
|---|---|---|
| [ARCHITECTURE.md](../ARCHITECTURE.md) | Arquitectura C4, ERD y secuencias | `backend/db/database.ts`, `backend/app.ts`, `src/` |
| [02_ARQUITECTURA_Y_FLUJO_USUARIO.md](02_ARQUITECTURA_Y_FLUJO_USUARIO.md) | Contenedores, recorridos y flujos por rol | Rutas, servicios, UI |
| [ARQUITECTURA_TRD.md](ARQUITECTURA_TRD.md) | Referencia técnica detallada y capas | Código real |
| [03_ESQUEMA_BASE_DATOS_Y_MODELO.md](03_ESQUEMA_BASE_DATOS_Y_MODELO.md) | Esquema relacional, integridad y migraciones | `backend/db/database.ts` |
| [04_DICCIONARIO_DE_DATOS.md](04_DICCIONARIO_DE_DATOS.md) | Diccionario canónico de datos y variables | Esquema SQLite y catálogo SCIC |
| [openapi.yaml](openapi.yaml) | Contrato HTTP documentado (OpenAPI 3.1) | `backend/app.ts`, `backend/routes/*.ts` |
| [diagrams/README.md](diagrams/README.md) | Índice de diagramas interactivos y aplicabilidad | JSON/HTML en `docs/diagrams/` |
| [12_SEPARACION_ROLES_Y_SIMPLIFICACION_UI.md](12_SEPARACION_ROLES_Y_SIMPLIFICACION_UI.md) | Matriz de vistas, ergonomía, modales y accesibilidad | Componentes `src/components/` |

### 1.3 Estado (cómo se opera, asegura y mantiene)
| Documento | Rol | Fuente de verdad |
|---|---|---|
| [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md) | Matriz RBAC/RACI, sesiones, CSRF y controles | Middlewares, rutas y pruebas |
| [05_GUIA_SEGURIDAD_Y_PERMISOS.md](05_GUIA_SEGURIDAD_Y_PERMISOS.md) | Guía consolidada de seguridad y mínimo privilegio | Enlaza a `SEGURIDAD_ACCESOS.md` |
| [06_MANUAL_OPERACIONES_Y_CHECKLIST.md](06_MANUAL_OPERACIONES_Y_CHECKLIST.md) | Go-live, respaldo, despliegue, rollback y contingencias | Scripts y comandos reales |
| [08_MANUAL_DEL_SISTEMA.md](08_MANUAL_DEL_SISTEMA.md) | Estructura técnica, entorno, ciclo de vida y verificación | `package.json`, `.env.example`, código |
| [09_MANUAL_DE_ADMINISTRACION.md](09_MANUAL_DE_ADMINISTRACION.md) | Gestión de usuarios, roles, sesiones y solicitudes | `UserManagementPanel.tsx`, `auth.routes.ts` |
| [10_MANUAL_DE_USUARIO.md](10_MANUAL_DE_USUARIO.md) | Guías paso a paso por perfil | Componentes de captura y revisión |
| [GUIA_DE_DESARROLLO_Y_BUENAS_PRACTICAS.md](GUIA_DE_DESARROLLO_Y_BUENAS_PRACTICAS.md) | Flujo de desarrollo seguro y calidad | `AGENTS.md`, `scripts/quality_gate.js` |
| [13_PLAN_DE_MEJORAS_Y_HOJA_DE_RUTA_TECNICA.md](13_PLAN_DE_MEJORAS_Y_HOJA_DE_RUTA_TECNICA.md) | Brechas priorizadas y próximos pasos | Auditoría y evidencia actual |
| [ACEPTACION_ENTREGA.md](ACEPTACION_ENTREGA.md) | Criterios de entrega y conformidad | Verificación ejecutada |
| [index.html](index.html) | Portal HTML navegable del corpus | Este índice y documentos enlazados |
| [manuals/](manuals/) | Manuales operativos: instalación, administrador, operador, soporte, seguridad | Documentos anteriores |

### 1.4 Historia (decisiones y evolución)
| Documento | Rol |
|---|---|
| [TAREAS_IMPLEMENTACION.md](TAREAS_IMPLEMENTACION.md) | Bitácora histórica de fases y tareas completadas |
| [AUDITORIA_TECNICA_SGDO_VSCC.md](AUDITORIA_TECNICA_SGDO_VSCC.md) | Registro histórico de auditoría técnica y hallazgos de fases |
| [adr/README.md](adr/README.md) | Índice de decisiones arquitectónicas (ADR-0001 a ADR-0013) |
| [11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md](11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md) | Prompts SDD, matriz de cambios recientes y evidencia de pruebas |
| [OPTIMIZACION_FLUJOS_TRABAJO.md](OPTIMIZACION_FLUJOS_TRABAJO.md) | Reglas operativas de trabajo para agentes y equipo |

---

## 2. Reglas de gobernanza documental

1. **Fuente de verdad:** código real, `backend/db/database.ts`, `schema_migrations`, pruebas y documentos existentes. Si no hay evidencia, usar `TBD` o `SUPUESTO A CONFIRMAR`.
2. **Sin duplicación:** el diccionario canónico es `04_DICCIONARIO_DE_DATOS.md`; `07_DICCIONARIO_DE_DATOS.md` es solo un alias de gobernanza. La seguridad canónica es `SEGURIDAD_ACCESOS.md`; `05_GUIA_SEGURIDAD_Y_PERMISOS.md` la resume y enlaza.
3. **Secretos y PII prohibidos:** no copiar `.env`, bases SQLite, `server_key.secret`, `invitaciones_formalizacion.csv`, `usuarios.md`, tokens, contraseñas, OTP, cédulas, teléfonos ni correos personales. Usar placeholders.
4. **Documentos históricos:** `AUDITORIA_TECNICA_SGDO_VSCC.md`, `TAREAS_IMPLEMENTACION.md` y ADRs previos se conservan; las correcciones se agregan como estado actual o nuevo ADR.
5. **Enlaces relativos:** todos los enlaces internos son relativos a `docs/` o al directorio del documento.
6. **Actualización:** todo cambio de esquema, endpoint, rol o regla de negocio debe reflejarse en el documento correspondiente y en un ADR cuando sea decisión arquitectónica.
7. **Portal:** `docs/index.html` es autocontenido, sin recursos externos obligatorios y accesible WCAG 2.2 AA como objetivo de diseño.
8. **Validación:** ver `ACEPTACION_ENTREGA.md` y `11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md`.

---

## 3. Hallazgos y brechas documentales conocidas (TBD)

| Tema | Estado | Evidencia |
|---|---|---|
| URL y topología productiva | Definida para migración | Servidor `192.168.1.210`, dominio `http://sgdo.mippci.gob.ve`, nginx solo HTTP (puerto 80, sin TLS) + systemd; ver `deploy/README.md` y [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md) |
| Sincronización multinodo | NO APLICA | SQLite local único y WAL; sin evidencia de clúster |
| Distribución TWA / app nativa | NO APLICA | PWA/Service Worker web; no hay empaquetado TWA en el repo |
| MFA real / Passkeys / PKI | NO IMPLEMENTADO | `dobleFactorAuth` es campo de UI; sin segundo factor verificado ni certificado |
| Recuperación de contraseña | DESHABILITADA | `auth.routes.ts` responde `503` hasta contar con canal OTP seguro |
| Verificación de enlaces y diagramas | VERIFICADA | Validación ad-hoc en `11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md` |
