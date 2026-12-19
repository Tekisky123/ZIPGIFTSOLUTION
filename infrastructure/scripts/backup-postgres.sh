#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
FILENAME="giftsolutiononline_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
pg_dump "${DATABASE_URL}" | gzip > "${BACKUP_DIR}/${FILENAME}"

# Retain last 14 days of local backups
find "${BACKUP_DIR}" -name "giftsolutiononline_*.sql.gz" -mtime +14 -delete
echo "Backup created: ${BACKUP_DIR}/${FILENAME}"
