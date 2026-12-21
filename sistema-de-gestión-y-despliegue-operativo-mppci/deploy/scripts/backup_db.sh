#!/usr/bin/env bash
# Respaldo consistente de la base SQLite del SGDO-VSCC en producción.
# Uso (como usuario sgdo o root):  bash deploy/scripts/backup_db.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/sgdo-vscc}"
DB_PATH="${DB_PATH:-$APP_DIR/backend/data/sgdo_soberano.db}"
STAMP="$(date +%Y%m%d-%H%M%S)"
DEST="${DB_PATH}.bak-${STAMP}"

if [ ! -f "$DB_PATH" ]; then
  echo "ERROR: no existe la base $DB_PATH" >&2
  exit 1
fi

# Copia consistente vía API de backup de SQLite (incluye WAL si está activo).
python3 - "$DB_PATH" "$DEST" <<'PY'
import sqlite3, sys
src_path, dst_path = sys.argv[1], sys.argv[2]
src = sqlite3.connect(src_path)
dst = sqlite3.connect(dst_path)
with dst:
    src.backup(dst)
check = sqlite3.connect(dst_path)
result = check.execute('PRAGMA integrity_check').fetchone()[0]
check.close()
dst.close()
src.close()
if result != 'ok':
    raise SystemExit(f'integrity_check falló: {result}')
PY

chmod 600 "$DEST"
echo "Respaldo creado: $DEST"
