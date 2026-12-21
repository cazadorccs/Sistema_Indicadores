# Despliegue en producción — SGDO-VSCC (solo HTTP, sin TLS)

**Servidor destino:** `192.168.1.210`  
**Dominio:** `http://sgdo.mippci.gob.ve`  
**Ruta de instalación:** `/opt/sgdo-vscc`  
**Puerto interno:** `127.0.0.1:3000` (solo accesible por nginx)  
**Puertos públicos:** solo `80/tcp` para la aplicación (además del acceso administrativo SSH)  
**Decisión de riesgo aceptado:** [ADR-0014](../docs/adr/ADR-0014-operacion-http-sin-tls.md)

> **Importante:** este despliegue opera **sin certificado SSL/TLS**. No se
> configura el puerto 443, no se redirige a `https://` y las cookies de sesión
> se emiten sin `Secure` (`COOKIE_SECURE=false`) para que funcionen sobre
> `http://`. Las credenciales y tokens viajan sin cifrar en la red; usar solo
> en la red institucional segmentada, con firewall y acceso restringido, y
> habilitar TLS en cuanto exista certificado.

---

## 1. Archivos de despliegue incluidos

| Archivo | Destino en el servidor | Propósito |
|---|---|---|
| `deploy/nginx/sgdo.mippci.gob.ve.conf` | `/etc/nginx/sites-available/sgdo.mippci.gob.ve` | Reverse proxy HTTP (puerto 80) hacia `127.0.0.1:3000`, sin TLS ni redirección a HTTPS |
| `deploy/systemd/sgdo-vscc.service` | `/etc/systemd/system/sgdo-vscc.service` | Servicio Node de producción |
| `deploy/env/production.env.example` | `/opt/sgdo-vscc/.env` | Variables de producción (copiar y completar secretos) |
| `deploy/scripts/backup_db.sh` | `/opt/sgdo-vscc/deploy/scripts/backup_db.sh` | Respaldo consistente de SQLite |
| `deploy/scripts/install_server.sh` | ejecutable en el servidor | Instalación/actualización asistida |

## 2. Requisitos del servidor

- Ubuntu/Debian con **Node.js 22.5+**, npm 10+, nginx, python3.
- Registro DNS `sgdo.mippci.gob.ve` → `192.168.1.210` (o hosts interno equivalente).
- Puerto **80** abierto para el dominio; puerto **3000 no expuesto** externamente.
- **No requiere certificado TLS** ni configuración de puerto 443.

## 3. Migración de archivos desde el entorno actual

Desde la máquina de origen (Windows/Linux), copiar el código sin `node_modules`, `.env`, `dist` ni datos sensibles, y la base respaldada:

```bash
# Código (ejemplo rsync; alternativamente scp/tar)
rsync -av --exclude node_modules --exclude dist --exclude .env \
  --exclude 'backend/data/*.db*' --exclude 'backend/data/*.secret' \
  --exclude 'backend/data/*.sql*' --exclude 'documentos/' \
  ./ usuario@192.168.1.210:/opt/sgdo-vscc/

# Base SQLite (usar el respaldo consistente generado localmente)
scp backend/data/sgdo_soberano.db.bak-20261221-114117 \
  usuario@192.168.1.210:/opt/sgdo-vscc/backend/data/sgdo_soberano.db
```

Opcional:
- `backend/data/server_key.secret`: copiar solo si se desea conservar sesiones/tokens previos; si se omite, se genera uno nuevo e invalida sesiones.
- `backend/data/invitaciones_formalizacion.csv`: contiene códigos de invitación en claro; no copiar salvo necesidad justificada.
- No copiar `.env`; se crea en el servidor con secretos propios.
- No copiar los shapefiles/`documentos/` si no son necesarios para operar (el sistema usa los geodatos incluidos en `src/data`).

En el servidor, permisos:

```bash
sudo mkdir -p /opt/sgdo-vscc/backend/data
sudo useradd --system --home /opt/sgdo-vscc --shell /usr/sbin/nologin sgdo || true
sudo chown -R sgdo:sgdo /opt/sgdo-vscc
sudo chmod 700 /opt/sgdo-vscc/backend/data
sudo chmod 600 /opt/sgdo-vscc/backend/data/sgdo_soberano.db
```

## 4. Configuración de entorno

```bash
sudo -u sgdo cp /opt/sgdo-vscc/deploy/env/production.env.example /opt/sgdo-vscc/.env
sudo chmod 600 /opt/sgdo-vscc/.env
sudo -u sgdo nano /opt/sgdo-vscc/.env
```

Valores obligatorios para el despliegue HTTP:

- `HOST=127.0.0.1`
- `PORT=3000`
- `CORS_ORIGINS="http://sgdo.mippci.gob.ve,http://192.168.1.210"`
- `TRUST_PROXY="true"`
- `COOKIE_SECURE="false"` (sin `Secure` porque no hay HTTPS)
- `SESSION_SECRET` ≥ 32 caracteres (`openssl rand -hex 32`)
- `DB_PATH="/opt/sgdo-vscc/backend/data/sgdo_soberano.db"`

Si la cuenta `SUPER_ADMIN` quedó bloqueada o la contraseña no coincide:

```bash
# Respaldo previo
sudo -u sgdo bash /opt/sgdo-vscc/deploy/scripts/backup_db.sh
# Editar .env y definir BOOTSTRAP_ADMIN_PASSWORD (mínimo 12 caracteres)
sudo -u sgdo bash -c 'cd /opt/sgdo-vscc && npm run bootstrap:admin'
```

Luego iniciar sesión con la cédula del `SUPER_ADMIN` y esa clave; el sistema solicitará formalización (foto/dispositivo). Para la foto puede usar la cámara del dispositivo móvil o cargar un archivo, ya que la cámara Web en vivo requiere contexto seguro HTTPS y no estará disponible por HTTP.

## 5. Instalación y arranque

Opción automatizada:

```bash
cd /opt/sgdo-vscc
sudo bash deploy/scripts/install_server.sh
```

El script valida `.env` y la base, instala dependencias (`npm ci`), compila (`npm run build`), instala nginx (solo puerto 80) y systemd, recarga nginx y arranca el servicio.

Opción manual:

```bash
cd /opt/sgdo-vscc
sudo -u sgdo npm ci
sudo -u sgdo npm run build
sudo cp deploy/nginx/sgdo.mippci.gob.ve.conf /etc/nginx/sites-available/sgdo.mippci.gob.ve
sudo ln -sf /etc/nginx/sites-available/sgdo.mippci.gob.ve /etc/nginx/sites-enabled/sgdo.mippci.gob.ve
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo cp deploy/systemd/sgdo-vscc.service /etc/systemd/system/sgdo-vscc.service
sudo systemctl daemon-reload
sudo systemctl enable --now sgdo-vscc
```

Si el servidor tenía antes un vhost con `listen 443`, al recargar nginx con la nueva configuración deja de escuchar en 443. Verificar que no quede otro vhost habilitado para el dominio.

## 6. Verificación posterior

```bash
sudo systemctl status sgdo-vscc --no-pager
sudo journalctl -u sgdo-vscc -n 50 --no-pager
sudo nginx -t
curl -fsS http://sgdo.mippci.gob.ve/api/v1/health
curl -sI http://sgdo.mippci.gob.ve/ | head -n 12
```

`curl` a `http://sgdo.mippci.gob.ve/` debe responder `200` y las cabeceras **no** deben incluir `Strict-Transport-Security`. No debe haber redirección a `https://`.

Comprobar desde navegador:

1. `http://sgdo.mippci.gob.ve` carga la SPA sin redirección a HTTPS.
2. Login con cédula + contraseña válida devuelve `200` y cookie `sgdo_session` con `HttpOnly; SameSite=Strict` **sin** `Secure`.
3. `/api/v1/auth/session` responde `200`.
4. El formulario de formalización completa correctamente (usar carga de archivo o cámara móvil para la foto).
5. `SUPER_ADMIN` ve **Documentación Institucional** en el menú lateral.
6. El puerto `3000` no es accesible desde otra máquina (`http://192.168.1.210:3000` debe fallar tras firewall).

## 7. Respaldo y rollback

- Respaldo manual: `sudo -u sgdo bash /opt/sgdo-vscc/deploy/scripts/backup_db.sh`.
- Programar cron diario (ejemplo):
  ```cron
  0 2 * * * sgdo /bin/bash /opt/sgdo-vscc/deploy/scripts/backup_db.sh >> /var/log/sgdo-backup.log 2>&1
  ```
- Rollback de aplicación: detener servicio, desplegar versión anterior (`git checkout`/copia), `npm ci && npm run build`, reiniciar.
- Rollback de datos: detener servicio y restaurar el `.db.bak-AAAAMMDD-HHMMSS` previo conservando permisos `600` y propietario `sgdo`.

## 8. Notas de seguridad y riesgo aceptado

- No versionar `.env`, bases SQLite, respaldos `.db.bak-*`, dumps `.sql`, `server_key.secret` ni `invitaciones_formalizacion.csv`.
- El servicio debe quedar solo en `127.0.0.1:3000`; nginx expone únicamente HTTP en el puerto 80.
- Sin TLS, las contraseñas y cookies de sesión viajan en claro por la red. Mitigaciones obligatorias mientras se opere así:
  - Limitar el acceso al puerto 80 a la red institucional/VPN y a los equipos autorizados.
  - No exponer el servicio a Internet.
  - Restringir SSH por firewall y usar autenticación por clave.
  - No reutilizar contraseñas personales en las cuentas del sistema.
- Cuando se disponga de certificado institucional o Let's Encrypt: agregar el servidor HTTPS (443) en nginx, cambiar `CORS_ORIGINS` a `https://sgdo.mippci.gob.ve`, poner `COOKIE_SECURE="true"` (o eliminar la variable para modo automático) y redirigir HTTP→HTTPS. Ver [ADR-0014](../docs/adr/ADR-0014-operacion-http-sin-tls.md).
- La cámara Web en vivo (`getUserMedia`), el Service Worker PWA y el portapapeles moderno requieren contexto seguro (HTTPS o localhost) y no estarán disponibles por HTTP; la aplicación funciona con carga de archivos para fotos y sin PWA.
