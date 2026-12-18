# 13 — Plan de Mejoras y Hoja de Ruta Técnica (SGDO-VSCC)

**Base:** [AUDITORIA_TECNICA_SGDO_VSCC.md](AUDITORIA_TECNICA_SGDO_VSCC.md), pruebas actuales y revisión de código al 2026-12-18.

---

## 1. Pilares de mejora

1. **Seguridad e identidad:** segundo factor real, PKI/certificado ministerial, recuperación controlada con canal seguro.
2. **Integridad y auditoría:** anclaje externo de cadena de hashes, política de respaldo/restauración automatizada, protección ante acceso directo al archivo SQLite.
3. **Datos y metodología:** fórmula oficial versionada de KPIs (sustituir promedio simple V1), validación de consolidación mensual con método aprobado, catálogo de métodos por indicador.
4. **Operación air-gapped:** eliminar dependencias externas de fuentes/teselas/CSP; build y portal 100% offline.
5. **Experiencia y accesibilidad:** WCAG 2.2 AA completo, focus trap en modales, etiquetas asociadas, objetivos táctiles, alternativa textual en gráficos.
6. **Calidad de software:** migración a TypeScript `strict`, deuda de tipos React, pruebas E2E, documentación viva automatizada.

## 2. Recomendaciones priorizadas

| # | Recomendación | Impacto | Esfuerzo | Estado |
|---|---|---|---|---|
| 1 | Implementar MFA real/TOTP o segundo factor institucional (no solo campo UI) | Alto | Medio | Pendiente |
| 2 | Definir e implementar recuperación de contraseña con canal OTP seguro | Alto | Medio | Deshabilitada actualmente |
| 3 | Integrar PKI/certificado institucional para firma no repudiable | Alto | Alto | Pendiente |
| 4 | Anclaje externo (WORM/tercero) de la cadena de auditoría | Alto | Alto | Pendiente |
| 5 | Automatizar respaldo/restauración SQLite con verificación de hash | Alto | Bajo | Manual documentado |
| 6 | Fórmula oficial de 8 KPIs y versión metodológica aprobada | Medio | Medio | V1 promedio simple |
| 7 | Eliminar recursos externos (Google Fonts, unpkg, teselas) para air-gapped | Medio | Medio | Deuda técnica |
| 8 | Completar WCAG 2.2 AA: labels, focus trap, contraste, reduced motion | Medio | Medio | Parcial |
| 9 | Migrar TypeScript a `strict` y resolver deuda de tipos | Medio | Medio | Pendiente |
| 10 | Añadir pruebas E2E de flujos críticos y contrato OpenAPI | Medio | Medio | Parcial (pruebas HTTP/unitarias) |
| 11 | Portal documental y validación de enlaces/JSON/OpenAPI automatizada | Bajo | Bajo | Implementado en esta entrega |
| 12 | Endpoint administrativo de alta directa de usuarios (si se requiere) | Bajo | Medio | No existe; flujo actual por solicitud/aprobación |

## 3. Riesgos y siguientes pasos

- **Riesgo:** afirmar controles no implementados (MFA, PKI, multinodo). Mitigación: documentar límites explícitos (ver `05_GUIA_SEGURIDAD_Y_PERMISOS.md` y `11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md`).
- **Riesgo:** pérdida de datos por respaldo manual. Mitigación: priorizar automatización y prueba de restauración.
- **Riesgo:** dependencia de red externa en entorno air-gapped. Mitigación: inventariar URLs en `src/`, CSP y `<link>` y sustituir por activos locales.
- **Siguiente paso recomendado:** cerrar brechas 1–2 y 5–8 en un ciclo de seguridad/operación, con ADR para MFA/PKI.

## 4. Referencias
- [AUDITORIA_TECNICA_SGDO_VSCC.md](AUDITORIA_TECNICA_SGDO_VSCC.md) · [12_SEPARACION_ROLES_Y_SIMPLIFICACION_UI.md](12_SEPARACION_ROLES_Y_SIMPLIFICACION_UI.md) · [06_MANUAL_OPERACIONES_Y_CHECKLIST.md](06_MANUAL_OPERACIONES_Y_CHECKLIST.md) · [adr/README.md](adr/README.md)
