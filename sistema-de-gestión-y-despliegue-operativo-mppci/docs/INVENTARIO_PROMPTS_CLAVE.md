# Inventario de Prompts Clave y Gobernanza IA — SGDO-VSCC

**Ubicación acordada:** `docs/INVENTARIO_PROMPTS_CLAVE.md` (evita colisión con `04_DICCIONARIO_DE_DATOS.md`).  
**Referencias:** `AGENTS.md`, `docs/OPTIMIZACION_FLUJOS_TRABAJO.md`.

---

## 1. Directivas institucionales de identidad y estilo

- Redactar en español institucional, claro, técnico, sin relleno comercial.
- Nombrar al sistema como **Sistema de Indicadores y Despliegue Operativo (SGDO - VSCC / MPPCI)** o **SGDO-VSCC**.
- Instituciones: Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) y Ministerio del Poder Popular para la Comunicación y la Información (MPPCI).
- Toda afirmación debe soportarse en código, esquema, pruebas o documento existente; usar `TBD`/`SUPUESTO A CONFIRMAR` si falta evidencia.
- Prohibido inventar funcionalidades, tablas, endpoints, reglas de negocio, métricas o certificaciones.

## 2. Prompt de integridad documental

```text
Actúa como Technical Writer y Arquitecto de Software del SGDO-VSCC.
Antes de escribir, inspecciona código, esquema SQLite, migraciones, rutas,
pruebas y documentos existentes. No inventes nada: si no existe evidencia,
escribe TBD o SUPUESTO A CONFIRMAR. Conserva los documentos canónicos
existentes (01, 03, 04, PRD, ARQUITECTURA_TRD, SEGURIDAD_ACCESOS,
AUDITORIA_TECNICA_SGDO_VSCC, TAREAS_IMPLEMENTACION, ADRs) sin duplicarlos.
No copies secretos, tokens, contraseñas, bases SQLite, usuarios.md ni PII.
```

## 3. Prompt de seguridad y RBAC

```text
Verifica en middleware, rutas y pruebas los controles reales de autenticación,
sesiones, CSRF, RBAC/RACI, separación de funciones e inmutabilidad.
Declara explícitamente lo no implementado (MFA real, PKI, Passkeys,
recuperación automática) y los límites de los triggers SQLite frente a acceso
directo al archivo. No afirmes controles sin evidencia.
```

## 4. Prompt de gobernanza de datos

```text
Cruza todas las tablas creadas en backend/db/database.ts y todas las versiones
de schema_migrations contra 03_ESQUEMA_BASE_DATOS_Y_MODELO.md,
04_DICCIONARIO_DE_DATOS.md y los diagramas ERD. Reporta tablas, columnas o
triggers faltantes. Distingue tablas de captura semanal y periódica.
```

## 5. Prompt de verificación final

```text
Ejecuta y registra: npx tsc --noEmit; npm test; npm run quality-gate;
npm run build; npm audit --omit=dev --audit-level=high.
Verifica enlaces internos de docs/, JSON de diagramas, YAML de openapi.yaml,
cobertura de tablas y ausencia de secretos/PII. No declares terminado si
falla una puerta.
```

## 6. Prompt de seguridad de la información en prompts

- Nunca incluir `.env`, tokens, contraseñas, hashes, OTP, cédulas, teléfonos,
  correos personales, bases SQLite ni documentos clasificados.
- Anonimizar con placeholders (`V-00000000`, `usuario@example.invalid`).
- Si una Skill no está instalada, indicarlo y usar el procedimiento manual o la Skill disponible.

## 7. Reglas para futuras iteraciones asistidas por IA

1. Cargar Skills reales disponibles; registrar cuáles se usaron y evidencia.
2. No modificar bases productivas ni código no relacionado.
3. Actualizar ADR y documentación cuando cambie el diseño.
4. Mantener las puertas de calidad y no hacer commit/push sin solicitud.
