#!/usr/bin/env bash
# ==============================================================================
# AnalogHub Automated Backup Script (PostgreSQL 16 + pgvector & MinIO Scan Media)
# - Custom compressed pg_dump (-Fc -Z9) + SHA-256 verification file
# - Incremental MinIO mirror (mc mirror --preserve) to analoghub-backups/media/
# - Optional off-site sync to REMOTE_BACKUP_ENDPOINT (Cloudflare R2 / AWS S3)
# - GFS rotation: keep last 7 daily + 4 Sunday weekly backups
# - Publishes analoghub-backups/meta/last-backup.json for Actuator BackupHealthIndicator
# ==============================================================================
set -euo pipefail

START_EPOCH="$(date -u +%s)"
RUN_DATE="$(date -u +%Y-%m-%d)"
RUN_TS="$(date -u +%Y-%m-%d_%H%M%S)"
ISO_TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
DAY_OF_WEEK="$(date -u +%u)" # 7 = Sunday

POSTGRES_HOST="${POSTGRES_HOST:-localhost}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
POSTGRES_DB="${POSTGRES_DB:-analoghub}"
POSTGRES_USER="${POSTGRES_USER:-analoghub}"
export PGPASSWORD="${PGPASSWORD:-${POSTGRES_PASSWORD:-analoghub_dev_pass}}"

MINIO_ENDPOINT="${MINIO_ENDPOINT:-http://localhost:9000}"
MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-${STORAGE_ACCESS_KEY:-minioadmin}}"
MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-${STORAGE_SECRET_KEY:-minioadmin123}}"
MINIO_MEDIA_BUCKET="${MINIO_MEDIA_BUCKET:-${STORAGE_BUCKET_NAME:-analoghub-media}}"
BACKUP_BUCKET_NAME="${BACKUP_BUCKET_NAME:-analoghub-backups}"

BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
BACKUP_WEEKLY_RETENTION="${BACKUP_WEEKLY_RETENTION:-4}"

REMOTE_BACKUP_ENDPOINT="${REMOTE_BACKUP_ENDPOINT:-}"
REMOTE_BACKUP_ACCESS_KEY="${REMOTE_BACKUP_ACCESS_KEY:-}"
REMOTE_BACKUP_SECRET_KEY="${REMOTE_BACKUP_SECRET_KEY:-}"
REMOTE_BACKUP_BUCKET="${REMOTE_BACKUP_BUCKET:-analoghub-backups}"

WORK_DIR="${BACKUP_WORK_DIR:-/tmp/analoghub-backup}/${RUN_TS}"
mkdir -p "${WORK_DIR}"

DUMP_FILENAME="analoghub-${RUN_TS}.dump"
DUMP_PATH="${WORK_DIR}/${DUMP_FILENAME}"
SHA_PATH="${DUMP_PATH}.sha256"
META_PATH="${WORK_DIR}/last-backup.json"
DUMP_OBJECT_KEY="postgres/${RUN_DATE}/${DUMP_FILENAME}"

STATUS="SUCCESS"
ERROR_MSG=""
DUMP_SIZE_BYTES=0
SHA256_HASH=""
REMOTE_SYNCED="false"
MEDIA_SYNCED="false"

cleanup() {
  rm -rf "${WORK_DIR}"
}
trap cleanup EXIT

log() {
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] [backup-all] $*"
}

write_status_json() {
  local end_epoch duration
  end_epoch="$(date -u +%s)"
  duration=$((end_epoch - START_EPOCH))
  cat > "${META_PATH}" <<EOF
{
  "timestamp": "${ISO_TIMESTAMP}",
  "status": "${STATUS}",
  "database": "${POSTGRES_DB}",
  "dumpFile": "${DUMP_OBJECT_KEY}",
  "dumpSizeBytes": ${DUMP_SIZE_BYTES},
  "sha256": "${SHA256_HASH}",
  "mediaSynced": ${MEDIA_SYNCED},
  "remoteSynced": ${REMOTE_SYNCED},
  "durationSeconds": ${duration},
  "error": "${ERROR_MSG}"
}
EOF
  mc cp --quiet "${META_PATH}" "local/${BACKUP_BUCKET_NAME}/meta/last-backup.json" || true
  if [ -n "${REMOTE_BACKUP_ENDPOINT}" ] && [ "${REMOTE_SYNCED}" = "true" ]; then
    mc cp --quiet "${META_PATH}" "remote/${REMOTE_BACKUP_BUCKET}/meta/last-backup.json" || true
  fi
}

on_error() {
  STATUS="FAILED"
  ERROR_MSG="Backup failed at line $1"
  log "ERROR: ${ERROR_MSG}"
  write_status_json
  exit 1
}
trap 'on_error $LINENO' ERR

log "Configuring MinIO client alias..."
mc alias set local "${MINIO_ENDPOINT}" "${MINIO_ACCESS_KEY}" "${MINIO_SECRET_KEY}" --api S3v4 >/dev/null
mc mb --ignore-existing "local/${BACKUP_BUCKET_NAME}" >/dev/null

# 1. PostgreSQL compressed custom dump (preserves pgvector + flyway_schema_history)
log "Running pg_dump for database '${POSTGRES_DB}' at ${POSTGRES_HOST}:${POSTGRES_PORT}..."
pg_dump \
  --host="${POSTGRES_HOST}" \
  --port="${POSTGRES_PORT}" \
  --username="${POSTGRES_USER}" \
  --dbname="${POSTGRES_DB}" \
  --format=custom \
  --compress=9 \
  --no-owner \
  --no-privileges \
  --file="${DUMP_PATH}"

# 2. Generate SHA-256 checksum
sha256sum "${DUMP_PATH}" | awk '{print $1 "  " "'"${DUMP_FILENAME}"'"}' > "${SHA_PATH}"
SHA256_HASH="$(awk '{print $1}' "${SHA_PATH}")"
DUMP_SIZE_BYTES="$(stat -c%s "${DUMP_PATH}" 2>/dev/null || wc -c < "${DUMP_PATH}" | tr -d ' ')"
log "PostgreSQL dump completed: ${DUMP_FILENAME} (${DUMP_SIZE_BYTES} bytes, sha256=${SHA256_HASH})"

# 3. Upload PostgreSQL dump + checksum to MinIO backup bucket
mc cp --quiet "${DUMP_PATH}" "local/${BACKUP_BUCKET_NAME}/${DUMP_OBJECT_KEY}"
mc cp --quiet "${SHA_PATH}" "local/${BACKUP_BUCKET_NAME}/${DUMP_OBJECT_KEY}.sha256"

# Save Sunday weekly copy under postgres-weekly/
if [ "${DAY_OF_WEEK}" = "7" ]; then
  log "Sunday detected — storing weekly snapshot under postgres-weekly/${RUN_DATE}/"
  mc cp --quiet "${DUMP_PATH}" "local/${BACKUP_BUCKET_NAME}/postgres-weekly/${RUN_DATE}/${DUMP_FILENAME}"
  mc cp --quiet "${SHA_PATH}" "local/${BACKUP_BUCKET_NAME}/postgres-weekly/${RUN_DATE}/${DUMP_FILENAME}.sha256"
fi

# 4. Incremental MinIO media mirror (analoghub-media -> analoghub-backups/media/)
log "Mirroring scan archive bucket '${MINIO_MEDIA_BUCKET}' -> '${BACKUP_BUCKET_NAME}/media/'..."
mc mirror --preserve --overwrite "local/${MINIO_MEDIA_BUCKET}" "local/${BACKUP_BUCKET_NAME}/media" >/dev/null
MEDIA_SYNCED="true"
log "Local MinIO mirror completed."

# 5. Optional off-site sync to external S3 / Cloudflare R2
if [ -n "${REMOTE_BACKUP_ENDPOINT}" ] && [ -n "${REMOTE_BACKUP_ACCESS_KEY}" ] && [ -n "${REMOTE_BACKUP_SECRET_KEY}" ]; then
  log "Syncing backups off-site to ${REMOTE_BACKUP_ENDPOINT}/${REMOTE_BACKUP_BUCKET}..."
  mc alias set remote "${REMOTE_BACKUP_ENDPOINT}" "${REMOTE_BACKUP_ACCESS_KEY}" "${REMOTE_BACKUP_SECRET_KEY}" --api S3v4 >/dev/null
  mc mb --ignore-existing "remote/${REMOTE_BACKUP_BUCKET}" >/dev/null || true
  mc cp --quiet "${DUMP_PATH}" "remote/${REMOTE_BACKUP_BUCKET}/${DUMP_OBJECT_KEY}"
  mc cp --quiet "${SHA_PATH}" "remote/${REMOTE_BACKUP_BUCKET}/${DUMP_OBJECT_KEY}.sha256"
  mc mirror --preserve --overwrite "local/${MINIO_MEDIA_BUCKET}" "remote/${REMOTE_BACKUP_BUCKET}/media" >/dev/null
  REMOTE_SYNCED="true"
  log "Off-site backup sync completed."
fi

# 6. GFS Rotation: prune daily backups older than BACKUP_RETENTION_DAYS and weekly older than 4*7 days
log "Applying retention policy (${BACKUP_RETENTION_DAYS} daily / ${BACKUP_WEEKLY_RETENTION} Sunday weekly)..."
mc rm --recursive --force --older-than "${BACKUP_RETENTION_DAYS}d" "local/${BACKUP_BUCKET_NAME}/postgres/" >/dev/null 2>&1 || true
WEEKLY_DAYS=$((BACKUP_WEEKLY_RETENTION * 7))
mc rm --recursive --force --older-than "${WEEKLY_DAYS}d" "local/${BACKUP_BUCKET_NAME}/postgres-weekly/" >/dev/null 2>&1 || true

# 7. Publish last-backup.json metadata for Spring Boot Actuator BackupHealthIndicator
write_status_json
log "Backup finished successfully (status=SUCCESS, key=${DUMP_OBJECT_KEY})."
