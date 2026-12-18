# Manual de Instalación — SGDO-VSCC

**Referencias:** [README.md](../../README.md) · [08_MANUAL_DEL_SISTEMA.md](../08_MANUAL_DEL_SISTEMA.md) · [06_MANUAL_OPERACIONES_Y_CHECKLIST.md](../06_MANUAL_OPERACIONES_Y_CHECKLIST.md)

## 1. Requisitos

- Node.js 22.5 o superior (módulo `node:sqlite`).
- npm 10 o superior.
- Windows/Linux con permisos de escritura en `backend/data/`.
- Navegador moderno para la SPA.

## 2. Instalación local

```bash
cd sistema-de-gestión-y-despliegue-operativo-mppci
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
```

Editar `.env` localmente con valores institucionales (nunca versionar):
- `SESSION_SECRET` ≥ 32 caracteres.
- `BOOTSTRAP_ADMIN_PASSWORD` solo para base nueva/primer administrador.
- `CORS_ORIGINS` y `TRUST_PROXY` según despliegue.

## 3. Inicialización de base y arranque

```bash
npm run dev        # desarrollo en http://localhost:3000
# o producción local
npm run build
npm run start
```

Las migraciones (`001`–`007`) se aplican automáticamente al iniciar sobre `backend/data/sgdo_soberano.db` (o `DB_PATH`).

## 4. Verificación de instalación

```bash
npx tsc --noEmit
npm test
npm run quality-gate
npm run build
```

Comprobar salud: `GET http://localhost:3000/api/v1/health` → `{"status":"ok", ...}`.

## 5. Primer administrador

- No existen credenciales por defecto.
- Definir `BOOTSTRAP_ADMIN_PASSWORD` antes del arranque en base nueva, o ejecutar `npm run bootstrap:admin` según procedimiento controlado.
- Una vez formalizado el administrador, retirar `BOOTSTRAP_ADMIN_PASSWORD` del entorno.
