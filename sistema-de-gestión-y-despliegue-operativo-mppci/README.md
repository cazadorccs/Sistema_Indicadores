<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Sistema de Gestión y Despliegue Operativo (SGDO) — VSCC MIPPCI

Plataforma unificada para la rectoría, seguimiento de indicadores, telemetría de radiodifusión/TDA, monitoreo ciberdefensivo y despliegue operativo comunicacional de los 20 entes adscritos a la Vicepresidencia Sectorial de Comunicación y Cultura (VSCC / MIPPCI).

---

## 🚀 Puesta en Marcha Local

**Requisitos:** Node.js v22.5+ (por `node:sqlite`) y npm 10+.

1. **Instalar dependencias:**
   ```bash
   npm install
   ```
2. **Configurar el primer administrador (solo la primera vez):**
   ```bash
   # Cree un .env basado en .env.example y defina una clave de al menos 12 caracteres
   BOOTSTRAP_ADMIN_PASSWORD="clave-institucional-de-bootstrap"
   npm run bootstrap:admin
   ```
3. **Iniciar servidor de desarrollo:**
   ```bash
   npm run dev
   ```
   El sistema quedará disponible en `http://localhost:3000`.

> **Seguridad:** no existen credenciales por defecto. El login sin servidor está
> deshabilitado. Las rutas operativas y administrativas exigen una sesión
> persistida y revocable. La auditoría es append-only y los sellos de refrendo
> están encadenados. La recuperación automática de contraseña permanece
> deshabilitada hasta contar con un canal institucional seguro de entrega del
> código OTP.

---

## 📚 Documentación Institucional

* [Optimización de Flujos de Trabajo, Skills y Ollama Local](docs/OPTIMIZACION_FLUJOS_TRABAJO.md)
* [Auditoría Técnica Integral y Plan de Mejora](docs/AUDITORIA_TECNICA_SGDO_VSCC.md)
* [Registro de Cambios, Gobernanza RBAC y Mejoras de Seguridad](file:///d:/Documents/Mippci/VSCC/Sistema_Indicadores/sistema-de-gestión-y-despliegue-operativo-mppci/documentos/documentación/REGISTRO_DE_CAMBIOS_Y_MEJORAS_SISTEMA_SGDO_VSCC.md)
* [Plan Maestro de 5 Tableros Especializados Interconectados](file:///d:/Documents/Mippci/VSCC/Sistema_Indicadores/sistema-de-gestión-y-despliegue-operativo-mppci/documentos/documentación/PLAN%20MAESTRO%20DE%20IMPLEMENTACIÓN%20-%20SISTEMA%20DE%205%20TABLEROS%20ESPECIALIZADOS%20INTERCONECTADOS.md)
* [Manual Metodológico del SGDO](file:///d:/Documents/Mippci/VSCC/Sistema_Indicadores/sistema-de-gestión-y-despliegue-operativo-mppci/documentos/documentación/MANUAL_METODOLOGICO_SGDO_VSCC.md)


---

## Despliegue en Producción

Destino de migración: servidor `192.168.1.210`, dominio `http://sgdo.mippci.gob.ve` (nginx solo HTTP en puerto 80, sin TLS ni redirección a HTTPS; cookies sin `Secure` con `COOKIE_SECURE=false`). Configuración de nginx, systemd, variables de entorno, migración de base y respaldo en [deploy/README.md](deploy/README.md); decisión y riesgo aceptado en [ADR-0014](docs/adr/ADR-0014-operacion-http-sin-tls.md).

---

## Corpus Documental Institucional

- [Índice y gobernanza documental](docs/INDICE_DOCUMENTACION.md)
- [Portal HTML institucional](docs/index.html)
- [Arquitectura y flujo de usuario](docs/02_ARQUITECTURA_Y_FLUJO_USUARIO.md)
- [Seguridad y permisos](docs/05_GUIA_SEGURIDAD_Y_PERMISOS.md)
- [Manuales operativos](docs/manuals/MANUAL_INSTALACION.md)
- [Contrato OpenAPI 3.1](docs/openapi.yaml)
- [Diagramas interactivos](docs/diagrams/README.md)
- [Registro de ADRs](docs/adr/README.md)

> El enlace histórico a `usuarios.md` fue retirado de esta sección por contener datos sensibles/PII. No versionar ni citar ese archivo en documentación.
