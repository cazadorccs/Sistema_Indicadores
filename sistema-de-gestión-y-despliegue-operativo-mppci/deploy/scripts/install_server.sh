#!/usr/bin/env bash
# Instalación / actualización asistida del SGDO-VSCC en el servidor 192.168.1.210
# Dominio: http://sgdo.mippci.gob.ve (despliegue solo HTTP, sin TLS)
# Ejecutar como root desde /opt/sgdo-vscc (o indicar APP_DIR).
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/sgdo-vscc}"
APP_USER="${APP_USER:-sgdo}"
DOMAIN="${DOMAIN:-sgdo.mippci.gob.ve}"
NGINX_AVAILABLE="/etc/nginx/sites-available/${DOMAIN}"
NGINX_ENABLED="/etc/nginx/sites-enabled/${DOMAIN}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Ejecute este script como root (sudo)." >&2
  exit 1
fi

if [ ! -d "$APP_DIR" ]; then
  echo "No existe $APP_DIR" >&2
  exit 1
fi

if [ ! -f "$APP_DIR/.env" ]; then
  echo "Falta $APP_DIR/.env. Copie deploy/env/production.env.example y complete secretos." >&2
  exit 1
fi

if [ ! -f "$APP_DIR/backend/data/sgdo_soberano.db" ]; then
  echo "Advertencia: no existe $APP_DIR/backend/data/sgdo_soberano.db; se creará una base nueva al iniciar."
fi

# Verificación informativa de configuración HTTP sin cookies Secure.
if ! grep -Eq '^[[:space:]]*COOKIE_SECURE=["'\'']?false["'\'']?[[:space:]]*$' "$APP_DIR/.env"; then
  echo "Advertencia: COOKIE_SECURE=false no está explícito en .env; en HTTP las cookies Secure no se enviarán." >&2
fi

# Usuario de servicio
if ! id -u "$APP_USER" >/dev/null 2>&1; then
  useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
fi

mkdir -p "$APP_DIR/backend/data"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
chmod 700 "$APP_DIR/backend/data"
if [ -f "$APP_DIR/backend/data/sgdo_soberano.db" ]; then
  chmod 600 "$APP_DIR/backend/data/sgdo_soberano.db"
fi
if [ -f "$APP_DIR/.env" ]; then
  chmod 600 "$APP_DIR/.env"
fi

cd "$APP_DIR"
sudo -u "$APP_USER" npm ci
sudo -u "$APP_USER" npm run build

# nginx solo HTTP (puerto 80); no se configura TLS ni redirección a HTTPS.
cp "$APP_DIR/deploy/nginx/${DOMAIN}.conf" "$NGINX_AVAILABLE"
ln -sf "$NGINX_AVAILABLE" "$NGINX_ENABLED"
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

# systemd
cp "$APP_DIR/deploy/systemd/sgdo-vscc.service" /etc/systemd/system/sgdo-vscc.service
systemctl daemon-reload
systemctl enable sgdo-vscc
systemctl restart sgdo-vscc

sleep 2
curl -fsS "http://${DOMAIN}/api/v1/health" >/dev/null
echo "SGDO-VSCC instalado/actualizado en http://${DOMAIN} (${APP_DIR})."
