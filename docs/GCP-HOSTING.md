# Hosting Ripple on GCP, mirrored with a Studio

One small VM runs the same `server/serve.ts` you run locally. Caddy sits in front of it and obtains TLS on its own.
A Mac (the "Studio") keeps a local session directory in two-way sync with the VM, so work goes on
offline and catches up when the network returns. Every command below is a dry run unless you add
`--apply` (provision.sh) or `--install` (Studio setup). The tests check every one of them without
touching the cloud: `bun test tests/sync.test.ts`.

```
phone / browser ──https──▶ Caddy :443 ──▶ ripple (serve.ts --public-bind) ──▶ /var/lib/ripple-session (PD, daily snapshots)
                                              ▲                                        │
Studio (launchd: bin/ripple-sync) ──https─────┘                                        └─ systemd timer ─▶ GCS (versioned)
optional: coturn (host network, UDP relay range) for WebRTC peers behind symmetric NAT
```

## Security model

- **The server will not go public by accident.** `serve.ts` binds `0.0.0.0` only with `--public-bind`
  (or `RIPPLE_PUBLIC_BIND=1`) *and* a `RIPPLE_TOKEN` of 32–64 hex characters. Missing either one, it exits 2.
  Any other non-loopback, non-tailnet host also exits 2. `--public-origin` must be `https://`.
- **Every request needs the token** (`Authorization: Bearer …`) except `GET /healthz`. Writes also need
  `x-ripple: 1` and a same-origin (or absent) `Origin`. Board and card writes use the same
  If-Match / If-None-Match preconditions as the local server.
- **Desk-only routes don't exist in public mode.** `/api/hq/*` and `/api/desk/pr` return 404, so the
  laptop's agent surfaces never reach the internet.
- **Secrets are made on the VM, never passed through config.** At first boot the startup script writes
  the review token and the TURN secret (`openssl rand -hex 32`) to `/var/lib/ripple-session/.secrets/`
  (mode 0600). They are not in metadata, Terraform state, env files or backups. Fetch the token over
  IAP SSH with `provision.sh --apply token` or Terraform's `token_command` output.
- **Containers are confined.** The ripple container has a read-only root, drops every capability,
  sets `no-new-privileges` and publishes no port; only Caddy reaches `:43290`. coturn refuses
  private, link-local and loopback peers.
- **The VM is locked down too.** Shielded VM, OS Login, no project-wide SSH keys. SSH (tcp:22) is
  open only to Google's IAP range by default (`ssh_source_ranges`). The service account can only
  write logs and metrics, read the registry and administer the backup bucket.

## Provision: Terraform or gcloud

The two paths create the same resources. Pick one per project.

**Terraform** (`infra/gcp/terraform/`): needs Terraform ≥ 1.5 and the google provider.

```sh
cd infra/gcp/terraform
cp terraform.tfvars.example terraform.tfvars   # git-ignored; set project_id and domain
terraform init && terraform plan               # review it
terraform apply
terraform output static_ip                     # point DNS A <domain> at this
```

The startup script is `startup.sh.tftpl`, rendered by `templatefile()`. `infra/gcp/render-startup.ts`
renders the same template for provision.sh and the tests, so both paths boot identically.

**gcloud** (`infra/gcp/provision.sh`): no Terraform needed.

```sh
cp infra/gcp/.env.gcp.example infra/gcp/.env.gcp   # git-ignored; placeholders only, nothing secret
infra/gcp/provision.sh plan                        # prints every gcloud command; never calls gcloud
infra/gcp/provision.sh --apply up                  # idempotent: keeps resources that already exist
infra/gcp/provision.sh --apply build               # docker build --ssh default, push to Artifact Registry
infra/gcp/provision.sh --apply deploy latest       # point the VM at the tag, rerun its startup script
infra/gcp/provision.sh --apply status              # VM, IP, GET /healthz
infra/gcp/provision.sh --apply down                # deletes the VM, firewall, IP and snapshot policy; keeps the disk and bucket
```

Destructive commands ask for confirmation unless you pass `--yes`.

## What the VM runs

The startup script runs on every boot and is idempotent. It:

1. installs Docker;
2. formats the session disk on first use and mounts it at `/var/lib/ripple-session`;
3. generates any missing secrets;
4. writes `docker-compose.yml`, the `Caddyfile` and `.env`, logs in to the registry, and runs `docker compose up -d`;
5. installs a systemd timer for `gcs-backup.sh`.

Caddy needs DNS pointing at the static IP before it can get a certificate. Until then it retries.

The image (`infra/gcp/Dockerfile`) runs `server/serve.ts --host 0.0.0.0 --public-bind --no-whisper`
as a non-root user. On-device speech-to-text stays on the Studio and phone.

## The Studio mirror

```sh
infra/gcp/provision.sh --apply token | infra/studio/setup-studio-mirror.sh \
  --session ~/ripple-session --remote https://ripple.example.com --token-stdin   # prints the plist
# then the same command with --install: one sync round first, then a launchd agent (com.ripple.sync)
```

The token goes into `~/.config/ripple/sync.token` (0600), never into the plist. To run it by hand:

```sh
bin/ripple-sync --session DIR --remote https://HOST [--once] [--dry-run] \
  [--mode both|pull|push] [--prefer remote|local] [--interval 15] [--token-file P | --token-env NAME]
```

`--remote` must be `https://`; plain `http://` is accepted only for loopback (tests). A URL that
carries credentials, a query or a fragment is refused. The token comes from `RIPPLE_SYNC_TOKEN` by
default.

### What a round does

| Data | Where | Rule |
| --- | --- | --- |
| Boards | `data/boards/<id>.json` ↔ `/api/boards/<id>` | three-way compare against the last synced hash |
| Cards | `cards/<doc>.html` ↔ `/api/cards?doc=` | same |
| Events | `data/ripple.sqlite` ↔ `/api/events` | set union on the event key; duplicates are ignored, nothing is ever deleted |
| Room snapshot | `data/snapshot.bin` ↔ `/api/snapshot` | follows the host lease (below) |

- **One side changed:** the change wins. **Neither changed:** nothing to do.
- **Both changed:** `--prefer` decides; the default is `remote`. The losing copy is never lost: it
  is saved as `data/conflicts/<name>.conflict.<UTC stamp>.<ext>` and named in the round summary.
- **Deleted on one side, unchanged on the other:** the delete propagates. The removed copy is saved
  as `data/conflicts/<name>.deleted.<stamp>.<ext>`.
- **Last synced hashes** live in `data/sync-state.json` (0600). Delete this file to force a full
  compare; with no base, any difference counts as a conflict.
- **`--dry-run`** prints the plan and writes nothing on either side: no state file and no sqlite.
  **`--mode pull`** never writes to the remote; **`--mode push`** never writes locally.
- **A failed request** (bad token, network down) fails the round loudly. The loop then retries on
  the next interval.

### Host lease and epoch fencing

Only one peer at a time is the live host of the room snapshot.

- A peer claims the lease with `POST /api/host/claim {peerId}`. The claim bumps `epoch`.
- The holder keeps the lease alive with `POST /api/host/beat {peerId, epoch}` within `LEASE_MS`
  (15 s).
- A beat or snapshot write that carries an older epoch, or comes from another peer, gets `409 fenced`.
  A stale host that wakes up after a partition therefore cannot overwrite newer state.
- `PUT /api/snapshot?force=1` works only while no lease is live.

The mirror never pushes a snapshot over a live remote host, and never pulls one over a live local
host. It reports `held` and retries on a later round.

## Backups

- **Disk:** the session disk has a daily snapshot schedule (`snapshot_retention_days`, default 7).
- **Bucket:** `gcs-backup.sh` runs from a systemd timer (`backup_on_calendar`). It takes a
  consistent copy of the event database (`sqlite3 .backup`, or `VACUUM INTO` through the container)
  and uploads the rest of the session to a versioned bucket. The archive excludes the live WAL
  files and `.secrets/`. Public access to the bucket is blocked.
- **Retention:** a lifecycle rule (`backup_retention_days`, default 30) removes old versions.
  Restore by extracting an archive into a fresh session directory.

`gcs-backup.sh --dry-run --bucket NAME --session DIR` shows what would be uploaded.

## TURN (optional)

Set `enable_coturn = true` (or `RIPPLE_ENABLE_COTURN=1`). This opens 3478 tcp/udp and the UDP relay
range (`turn_min_port`–`turn_max_port`) and starts the compose `turn` profile on the host network. It
uses the generated static auth secret with time-limited credentials (`--use-auth-secret`). Leave it
off unless peers fail to connect directly. A relay costs bandwidth, and the firewall then opens a
port range to the internet.

## Cost

An `e2-small` VM, a 10 GB pd-balanced disk, a static IP and a few GB of versioned backups make a
low single-digit-dollar-per-day setup. Check current pricing for your region. `provision.sh --apply down`
stops the compute and IP charges and keeps your data.
