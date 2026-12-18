#!/usr/bin/env bash
# Back up a Ripple session directory to a versioned GCS bucket.
#
#   gcs-backup.sh --bucket NAME [--session DIR] [--prefix PATH] [--container NAME] [--dry-run]
#
# The event database is copied consistently (sqlite3 .backup, or VACUUM INTO through the running
# container when sqlite3 is not installed); the live sqlite/wal/shm files, temp dirs and the local
# .token are never archived. Bucket object versioning plus its lifecycle rule are the retention policy.
set -euo pipefail

SESSION=${RIPPLE_SESSION_DIR:-/var/lib/ripple-session}
BUCKET=${RIPPLE_BACKUP_BUCKET:-}
PREFIX=${RIPPLE_BACKUP_PREFIX:-ripple-session}
CONTAINER=${RIPPLE_CONTAINER:-ripple-ripple-1}
DRY=0

usage() { sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; }
while [ $# -gt 0 ]; do
  case "$1" in
    --bucket) BUCKET=${2:?}; shift 2 ;;
    --session) SESSION=${2:?}; shift 2 ;;
    --prefix) PREFIX=${2:?}; shift 2 ;;
    --container) CONTAINER=${2:?}; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

[ -n "$BUCKET" ] || { echo "set --bucket or RIPPLE_BACKUP_BUCKET" >&2; exit 2; }
[[ "$BUCKET" =~ ^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$ ]] || { echo "bad bucket name: $BUCKET" >&2; exit 2; }
[[ "$PREFIX" =~ ^[A-Za-z0-9._/-]+$ ]] || { echo "bad prefix: $PREFIX" >&2; exit 2; }
[ -d "$SESSION" ] || { echo "no session directory: $SESSION" >&2; exit 2; }

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DEST="gs://$BUCKET/$PREFIX/$STAMP.tar.gz"
DB="$SESSION/data/ripple.sqlite"

if [ "$DRY" = 1 ]; then
  echo "dry-run: would snapshot $DB (if present) and upload $SESSION to $DEST"
  exit 0
fi

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

# 1. consistent copy of the event database
if [ -f "$DB" ]; then
  if command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 "$DB" ".backup '$WORK/ripple.sqlite'"
  elif command -v docker >/dev/null 2>&1 && docker inspect "$CONTAINER" >/dev/null 2>&1; then
    # The container mounts the session read-write; write the copy into its data dir, then move it out.
    rm -f "$SESSION/data/.backup.sqlite"
    docker exec "$CONTAINER" bun -e "
      const { Database } = require('bun:sqlite');
      const db = new Database('/var/lib/ripple-session/data/ripple.sqlite', { readonly: true });
      db.exec(\"VACUUM INTO '/var/lib/ripple-session/data/.backup.sqlite'\");"
    mv "$SESSION/data/.backup.sqlite" "$WORK/ripple.sqlite"
  else
    echo "need sqlite3 on the host or a running container named $CONTAINER for a consistent DB copy" >&2
    exit 1
  fi
fi

# 2. archive everything else (live DB files, temp dirs, the token and VM secrets excluded)
tar -C "$SESSION" -czf "$WORK/session.tar.gz" \
  --exclude='./data/ripple.sqlite' --exclude='./data/ripple.sqlite-wal' --exclude='./data/ripple.sqlite-shm' \
  --exclude='./data/.backup.sqlite' --exclude='./data/tmp' --exclude='./data/worker-tmp' \
  --exclude='./.token' --exclude='./.secrets' --exclude='*.tmp' .
if [ -f "$WORK/ripple.sqlite" ]; then
  # add the consistent copy at its real path
  mkdir -p "$WORK/db/data" && mv "$WORK/ripple.sqlite" "$WORK/db/data/ripple.sqlite"
  gunzip "$WORK/session.tar.gz"
  tar -C "$WORK/db" -rf "$WORK/session.tar" ./data/ripple.sqlite
  gzip "$WORK/session.tar"
fi

# 3. upload
gcloud storage cp --quiet "$WORK/session.tar.gz" "$DEST"
echo "backed up $SESSION to $DEST"
