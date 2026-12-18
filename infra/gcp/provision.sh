#!/usr/bin/env bash
# Provision and operate the Ripple GCP host with plain gcloud: the same resources as ./terraform.
# Every command prints what it would run unless --apply is given (plan is always a dry run).
#
#   infra/gcp/provision.sh [--env FILE] [--apply] [--yes] COMMAND
#     plan              print every gcloud command `up` would run (default; never calls gcloud)
#     up                create what is missing: APIs, service account, registry, bucket, IP, firewall,
#                       snapshot policy, session disk, VM (idempotent: existing resources are kept)
#     build [TAG]       docker build --ssh default + push to the Artifact Registry repo
#     deploy TAG        point the VM at registry/ripple:TAG and rerun its startup script
#     status            the VM, its IP and GET /healthz
#     token             print the review token (read over IAP SSH; never stored locally)
#     down              delete the VM, firewall rules, IP and snapshot policy (keeps disk + bucket)
#
# Config comes from the env file (default infra/gcp/.env.gcp; see .env.gcp.example) and the
# environment. Secrets are generated on the VM; nothing secret is passed through this script.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
ENV_FILE=$HERE/.env.gcp
APPLY=0
YES=0
CMD=

while [ $# -gt 0 ]; do
  case "$1" in
    --env) ENV_FILE=$2; shift 2 ;;
    --apply) APPLY=1; shift ;;
    --yes) YES=1; shift ;;
    -h|--help) sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "unknown flag: $1" >&2; exit 2 ;;
    *) [ -z "$CMD" ] && { CMD=$1; shift; } || break ;;
  esac
done
CMD=${CMD:-plan}
[ "$CMD" = plan ] && APPLY=0

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  . "$ENV_FILE"
  set +a
fi

GCP_PROJECT=${GCP_PROJECT:-}
GCP_REGION=${GCP_REGION:-us-central1}
GCP_ZONE=${GCP_ZONE:-us-central1-a}
NAME=${RIPPLE_NAME:-ripple}
DOMAIN=${RIPPLE_DOMAIN:-}
MACHINE=${RIPPLE_MACHINE_TYPE:-e2-small}
DISK_GB=${RIPPLE_DISK_GB:-10}
TAG=${RIPPLE_IMAGE_TAG:-latest}
RELAY=${RIPPLE_RELAY:-}
COTURN=${RIPPLE_ENABLE_COTURN:-0}
TURN_MIN=${RIPPLE_TURN_MIN_PORT:-49160}
TURN_MAX=${RIPPLE_TURN_MAX_PORT:-49200}
BACKUP_DAYS=${RIPPLE_BACKUP_RETENTION_DAYS:-30}
SNAP_DAYS=${RIPPLE_SNAPSHOT_RETENTION_DAYS:-7}
CALENDAR=${RIPPLE_BACKUP_ON_CALENDAR:-*-*-* 03:17:00 UTC}
SSH_RANGES=${RIPPLE_SSH_SOURCE_RANGES:-35.235.240.0/20}

die() { echo "provision: $*" >&2; exit 2; }
[[ $NAME =~ ^[a-z][a-z0-9-]{0,20}$ ]] || die "RIPPLE_NAME must be lowercase letters, digits and dashes"
[ "$APPLY" = 0 ] || [ -n "$GCP_PROJECT" ] || die "set GCP_PROJECT (see infra/gcp/.env.gcp.example)"
PROJECT=${GCP_PROJECT:-your-gcp-project}

REGISTRY=$GCP_REGION-docker.pkg.dev/$PROJECT/$NAME
IMAGE=${RIPPLE_IMAGE:-$REGISTRY/ripple:$TAG}
BUCKET=${RIPPLE_BACKUP_BUCKET:-$PROJECT-$NAME-backups}
SA=$NAME-vm@$PROJECT.iam.gserviceaccount.com
VM=$NAME
DISK=$NAME-session
POLICY=$NAME-daily-snapshots
G=(gcloud --project "$PROJECT" --quiet)
Z=(--zone "$GCP_ZONE")
R=(--region "$GCP_REGION")

# run CMD...: execute with --apply, otherwise print it (shell-quoted) and carry on.
run() {
  if [ "$APPLY" = 1 ]; then "$@"; else printf '+'; printf ' %q' "$@"; printf '\n'; fi
}
# ensure DESCRIBE... -- CREATE...: create only when describe fails (only probes with --apply).
ensure() {
  local probe=()
  while [ "$1" != -- ]; do probe+=("$1"); shift; done
  shift
  if [ "$APPLY" = 1 ] && "${probe[@]}" >/dev/null 2>&1; then
    echo "= exists: ${probe[*]: -1}"
  else
    run "$@"
  fi
}
confirm() {
  [ "$APPLY" = 1 ] || return 0
  [ "$YES" = 1 ] && return 0
  read -r -p "$1 [y/N] " a
  [ "$a" = y ] || [ "$a" = Y ] || die "aborted"
}

cmd_up() {
  [ -n "$DOMAIN" ] || [ "$APPLY" = 0 ] || die "set RIPPLE_DOMAIN"
  local domain=${DOMAIN:-ripple.example.com}
  echo "# project=$PROJECT zone=$GCP_ZONE name=$NAME image=$IMAGE"
  run "${G[@]}" services enable compute.googleapis.com storage.googleapis.com artifactregistry.googleapis.com iam.googleapis.com logging.googleapis.com

  ensure "${G[@]}" iam service-accounts describe "$SA" -- \
    "${G[@]}" iam service-accounts create "$NAME-vm" --display-name "Ripple VM"
  for role in roles/logging.logWriter roles/monitoring.metricWriter; do
    run "${G[@]}" projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$SA" --role "$role" --condition None
  done

  ensure "${G[@]}" artifacts repositories describe "$NAME" --location "$GCP_REGION" -- \
    "${G[@]}" artifacts repositories create "$NAME" --repository-format docker --location "$GCP_REGION" --description "Ripple container images"
  run "${G[@]}" artifacts repositories add-iam-policy-binding "$NAME" --location "$GCP_REGION" --member "serviceAccount:$SA" --role roles/artifactregistry.reader

  LIFECYCLE=$(mktemp)
  STARTUP=$(mktemp)
  trap 'rm -f "$LIFECYCLE" "$STARTUP"' EXIT
  printf '{"rule":[{"action":{"type":"Delete"},"condition":{"age":%d}},{"action":{"type":"Delete"},"condition":{"isLive":false,"daysSinceNoncurrentTime":%d}}]}\n' "$BACKUP_DAYS" "$BACKUP_DAYS" > "$LIFECYCLE"
  ensure "${G[@]}" storage buckets describe "gs://$BUCKET" -- \
    "${G[@]}" storage buckets create "gs://$BUCKET" --location "$GCP_REGION" --uniform-bucket-level-access --public-access-prevention
  run "${G[@]}" storage buckets update "gs://$BUCKET" --versioning --lifecycle-file "$LIFECYCLE"
  run "${G[@]}" storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$SA" --role roles/storage.objectAdmin

  ensure "${G[@]}" compute addresses describe "$NAME-ip" "${R[@]}" -- \
    "${G[@]}" compute addresses create "$NAME-ip" "${R[@]}" --network-tier PREMIUM
  ensure "${G[@]}" compute firewall-rules describe "$NAME-web" -- \
    "${G[@]}" compute firewall-rules create "$NAME-web" --allow tcp:80,tcp:443,udp:443 --target-tags "$NAME-web" --source-ranges 0.0.0.0/0
  ensure "${G[@]}" compute firewall-rules describe "$NAME-ssh" -- \
    "${G[@]}" compute firewall-rules create "$NAME-ssh" --allow tcp:22 --target-tags "$NAME-web" --source-ranges "$SSH_RANGES"
  local tags=$NAME-web
  if [ "$COTURN" = 1 ]; then
    tags=$tags,$NAME-turn
    ensure "${G[@]}" compute firewall-rules describe "$NAME-turn" -- \
      "${G[@]}" compute firewall-rules create "$NAME-turn" --allow "udp:3478,tcp:3478,udp:$TURN_MIN-$TURN_MAX" --target-tags "$NAME-turn" --source-ranges 0.0.0.0/0
  fi

  ensure "${G[@]}" compute resource-policies describe "$POLICY" "${R[@]}" -- \
    "${G[@]}" compute resource-policies create snapshot-schedule "$POLICY" "${R[@]}" --daily-schedule --start-time 04:00 --max-retention-days "$SNAP_DAYS" --on-source-disk-delete keep-auto-snapshots
  ensure "${G[@]}" compute disks describe "$DISK" "${Z[@]}" -- \
    "${G[@]}" compute disks create "$DISK" "${Z[@]}" --size "${DISK_GB}GB" --type pd-balanced --resource-policies "$POLICY"

  local ip='<static-ip>'
  [ "$APPLY" = 1 ] && ip=$("${G[@]}" compute addresses describe "$NAME-ip" "${R[@]}" --format 'value(address)')
  local coturn_flag=false
  [ "$COTURN" = 1 ] && coturn_flag=true
  # Rendered locally in both modes (no cloud call) so a plan also proves the script parses.
  bun "$HERE/render-startup.ts" "domain=$domain" "image=$IMAGE" "registry_host=$GCP_REGION-docker.pkg.dev" \
    "session_device=$DISK" "relays=$RELAY" "enable_coturn=$coturn_flag" "turn_min_port=$TURN_MIN" "turn_max_port=$TURN_MAX" \
    "external_ip=$ip" "bucket=$BUCKET" "backup_calendar=$CALENDAR" > "$STARTUP"
  bash -n "$STARTUP" || die "rendered startup script failed bash -n"
  echo "# startup script: $(wc -l < "$STARTUP" | tr -d ' ') lines, bash -n ok"

  ensure "${G[@]}" compute instances describe "$VM" "${Z[@]}" -- \
    "${G[@]}" compute instances create "$VM" "${Z[@]}" --machine-type "$MACHINE" \
      --image-family debian-12 --image-project debian-cloud --boot-disk-size 20GB --boot-disk-type pd-balanced \
      --disk "name=$DISK,device-name=$DISK,mode=rw,boot=no,auto-delete=no" \
      --address "$NAME-ip" --network-tier PREMIUM --tags "$tags" \
      --service-account "$SA" --scopes cloud-platform \
      --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring \
      --metadata enable-oslogin=TRUE,block-project-ssh-keys=TRUE \
      --metadata-from-file "startup-script=$STARTUP" \
      --labels app=ripple
  # An existing VM gets the freshly rendered script; it runs on the next boot or `deploy`.
  run "${G[@]}" compute instances add-metadata "$VM" "${Z[@]}" --metadata-from-file "startup-script=$STARTUP"
  echo "# next: point DNS A $domain -> $ip, then: $0 --apply build && $0 --apply deploy $TAG"
}

cmd_build() {
  local tag=${1:-$TAG}
  local ref=$REGISTRY/ripple:$tag
  run gcloud auth configure-docker "$GCP_REGION-docker.pkg.dev" --quiet
  (cd "$ROOT" && run env DOCKER_BUILDKIT=1 docker build -f infra/gcp/Dockerfile --ssh default -t "$ref" .)
  run docker push "$ref"
}

ssh_vm() { run "${G[@]}" compute ssh "$VM" "${Z[@]}" --tunnel-through-iap --command "$1"; }

cmd_deploy() {
  local tag=${1:?usage: deploy TAG}
  [[ $tag =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]] || die "bad tag: $tag"
  local ref=$REGISTRY/ripple:$tag
  ssh_vm "echo '$ref' | sudo tee /opt/ripple/image.override >/dev/null && sudo google_metadata_script_runner startup"
}

cmd_status() {
  run "${G[@]}" compute instances describe "$VM" "${Z[@]}" --format 'table(name,status,networkInterfaces[0].accessConfigs[0].natIP)'
  [ -n "$DOMAIN" ] && run curl -fsS "https://$DOMAIN/healthz"
  return 0
}

cmd_token() { ssh_vm 'sudo cat /var/lib/ripple-session/.secrets/token'; }

cmd_down() {
  confirm "Delete VM $VM, its firewall rules, IP and snapshot policy in $PROJECT? (disk $DISK and gs://$BUCKET are kept)"
  run "${G[@]}" compute instances delete "$VM" "${Z[@]}" --keep-disks all
  for fw in "$NAME-web" "$NAME-ssh" "$NAME-turn"; do run "${G[@]}" compute firewall-rules delete "$fw" || true; done
  run "${G[@]}" compute addresses delete "$NAME-ip" "${R[@]}"
  run "${G[@]}" compute disks remove-resource-policies "$DISK" "${Z[@]}" --resource-policies "$POLICY" || true
  run "${G[@]}" compute resource-policies delete "$POLICY" "${R[@]}"
  echo "# kept: disk $DISK (session data) and gs://$BUCKET (backups); delete them by hand if you mean to"
}

[ "$APPLY" = 1 ] || echo "# dry run: nothing is executed (add --apply to run)" >&2
case "$CMD" in
  plan|up) cmd_up ;;
  build) cmd_build "${1:-}" ;;
  deploy) cmd_deploy "${1:-}" ;;
  status) cmd_status ;;
  token) cmd_token ;;
  down) cmd_down ;;
  *) die "unknown command: $CMD (see --help)" ;;
esac
