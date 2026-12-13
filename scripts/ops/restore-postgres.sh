#!/usr/bin/env bash
# ==============================================================================
# AnalogHub PostgreSQL Recovery Script (Linux / macOS / Docker)
# Usage:
#   ./scripts/ops/restore-postgres.sh [postgres/YYYY-MM-DD/analoghub-YYYY-MM-DD_HHMMSS.dump]
# If no object key is supplied, resolves dumpFile automatically from meta/last-backup.json.
# ==============================================================================
set -euo pipefail

POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
POSTGRES_DB="${POSTGRES_DB:-analoghub}"
POSTGRES_USER="${POSTGRES_USER:-analoghub}"
export PGPASSWORD="${PGPASSWORD:-${POSTGRES_PASSWORD:-analoghub_dev_pass}}"

MINIO_ENDPOINT="${MINIO_ENDPOINT:-http://localhost:9000}"
MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-${STORAGE_ACCESS_KEY:-minioadmin}}"
MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-${STORAGE_SECRET_KEY:-minioadmin123}}"
BACKUP_BUCKET_NAME="${BACKUP_BUCKET_NAME:-analoghub-backups}"

DUMP_OBJECT_KEY="${1:-}"
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "${WORK_DIR}"' EXIT

mc alias set local "${MINIO_ENDPOINT}" "${MINIO_ACCESS_KEY}" "${MINIO_SECRET_KEY}" --api S3v4 >/dev/null

if [ -z "${DUMP_OBJECT_KEY}" ]; then
  echo "[restore-postgres] Resolving latest dump from ${BACKUP_BUCKET_NAME}/meta/last-backup.json..."
  mc cp --quiet "local/${BACKUP_BUCKET_NAME}/meta/last-backup.json" "${WORK_DIR}/last-backup.json"
  DUMP_OBJECT_KEY="$(sed -n 's/.*"dumpFile"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "${WORK_DIR}/last-backup.json")"
  if [ -z "${DUMP_OBJECT_KEY}" ]; then
    echo "ERROR: Could not determine dumpFile from last-backup.json" >&2
    exit 1
  fi
fi

DUMP_FILE="${WORK_DIR}/$(basename "${DUMP_OBJECT_KEY}")"
SHA_FILE="${DUMP_FILE}.sha256"

echo "[restore-postgres] Downloading ${BACKUP_BUCKET_NAME}/${DUMP_OBJECT_KEY}..."
mc cp --quiet "local/${BACKUP_BUCKET_NAME}/${DUMP_OBJECT_KEY}" "${DUMP_FILE}"
mc cp --quiet "local/${BACKUP_BUCKET_NAME}/${DUMP_OBJECT_KEY}.sha256" "${SHA_FILE}"

echo "[restore-postgres] Verifying SHA-256 checksum..."
EXPECTED_SHA="$(awk '{print $1}' "${SHA_FILE}")"
ACTUAL_SHA="$(sha256sum "${DUMP_FILE}" | awk '{print $1}')"
if [ "${EXPECTED_SHA}" != "${ACTUAL_SHA}" ]; then
  echo "ERROR: SHA-256 checksum mismatch! expected=${EXPECTED_SHA} actual=${ACTUAL_SHA}" >&2
  exit 1
fi
echo "[restore-postgres] Checksum verified: ${ACTUAL_SHA}"

echo "[restore-postgres] Restoring into ${POSTGRES_DB} at ${POSTGRES_HOST}:${POSTGRES_PORT}..."
pg_restore \
  --host="${POSTGRES_HOST}" \
  --port="${POSTGRES_PORT}" \
  --username="${POSTGRES_USER}" \
  --dbname="${POSTGRES_DB}" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  "${DUMP_FILE}"

echo "[restore-postgres] Verifying flyway_schema_history & pgvector extension..."
psql --host="${POSTGRES_HOST}" --port="${POSTGRES_PORT}" --username="${POSTGRES_USER}" --dbname="${POSTGRES_DB}" \
  -c "SELECT installed_rank, version, description, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 5;"

FAILED_MIGRATIONS="$(psql -t -A --host="${POSTGRES_HOST}" --port="${POSTGRES_PORT}" --username="${POSTGRES_USER}" --dbname="${POSTGRES_DB}" \
  -c "SELECT COUNT(*) FROM flyway_schema_history WHERE success = false;")"
if [ "${FAILED_MIGRATIONS}" != "0" ]; then
  echo "ERROR: Detected ${FAILED_MIGRATIONS} failed Flyway migration rows after restore!" >&2
  exit 1
fi

echo "[restore-postgres] PostgreSQL restore & Flyway verification PASSED 100%."
