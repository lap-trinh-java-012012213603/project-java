#!/usr/bin/env bash
# ==============================================================================
# AnalogHub MinIO Scan Archive Recovery Script (Linux / macOS / Docker)
# Supports:
#   1. Full bucket restore:        ./scripts/ops/restore-minio.sh
#   2. Single-roll restore by ID:  ./scripts/ops/restore-minio.sh --roll-id <rollId> [--prefix <path>]
# ==============================================================================
set -euo pipefail

MINIO_ENDPOINT="${MINIO_ENDPOINT:-http://localhost:9000}"
MINIO_ACCESS_KEY="${MINIO_ACCESS_KEY:-${STORAGE_ACCESS_KEY:-minioadmin}}"
MINIO_SECRET_KEY="${MINIO_SECRET_KEY:-${STORAGE_SECRET_KEY:-minioadmin123}}"
MINIO_MEDIA_BUCKET="${MINIO_MEDIA_BUCKET:-${STORAGE_BUCKET_NAME:-analoghub-media}}"
BACKUP_BUCKET_NAME="${BACKUP_BUCKET_NAME:-analoghub-backups}"

ROLL_ID=""
CUSTOM_PREFIX=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --roll-id)
      ROLL_ID="$2"
      shift 2
      ;;
    --prefix)
      CUSTOM_PREFIX="$2"
      shift 2
      ;;
    *)
      echo "Unknown option: $1" >&2
      echo "Usage: $0 [--roll-id <rollId>] [--prefix <relative-prefix>]" >&2
      exit 1
      ;;
  esac
done

mc alias set local "${MINIO_ENDPOINT}" "${MINIO_ACCESS_KEY}" "${MINIO_SECRET_KEY}" --api S3v4 >/dev/null
mc mb --ignore-existing "local/${MINIO_MEDIA_BUCKET}" >/dev/null

if [ -n "${CUSTOM_PREFIX}" ]; then
  CLEAN_PREFIX="${CUSTOM_PREFIX#/}"
  echo "[restore-minio] Restoring prefix '${CLEAN_PREFIX}' from ${BACKUP_BUCKET_NAME}/media/ -> ${MINIO_MEDIA_BUCKET}/..."
  mc mirror --preserve --overwrite "local/${BACKUP_BUCKET_NAME}/media/${CLEAN_PREFIX}" "local/${MINIO_MEDIA_BUCKET}/${CLEAN_PREFIX}"
  echo "[restore-minio] Prefix restore completed."
  exit 0
fi

if [ -n "${ROLL_ID}" ]; then
  echo "[restore-minio] Searching backup archive for rollId='${ROLL_ID}' (matching rolls/${ROLL_ID}/)..."
  MATCHED_KEYS="$(mc find "local/${BACKUP_BUCKET_NAME}/media" --path "*rolls/${ROLL_ID}/*")"
  if [ -z "${MATCHED_KEYS}" ]; then
    echo "ERROR: No backup objects found matching rolls/${ROLL_ID}/ in ${BACKUP_BUCKET_NAME}/media" >&2
    exit 1
  fi
  COUNT=0
  while IFS= read -r full_path; do
    [ -z "${full_path}" ] && continue
    rel_key="${full_path#local/${BACKUP_BUCKET_NAME}/media/}"
    mc cp --quiet "${full_path}" "local/${MINIO_MEDIA_BUCKET}/${rel_key}"
    COUNT=$((COUNT + 1))
  done <<< "${MATCHED_KEYS}"
  echo "[restore-minio] Restored ${COUNT} object(s) for rollId='${ROLL_ID}' into '${MINIO_MEDIA_BUCKET}'."
  exit 0
fi

echo "[restore-minio] Restoring ENTIRE media bucket from ${BACKUP_BUCKET_NAME}/media -> ${MINIO_MEDIA_BUCKET}..."
mc mirror --preserve --overwrite "local/${BACKUP_BUCKET_NAME}/media" "local/${MINIO_MEDIA_BUCKET}"
echo "[restore-minio] Full MinIO scan archive restore completed."
