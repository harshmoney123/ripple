# One small VM running the Ripple container behind Caddy, a persistent session disk, a static IP,
# a versioned backup bucket and a least-privilege service account. See docs/GCP-HOSTING.md.

locals {
  registry      = "${var.region}-docker.pkg.dev/${var.project_id}/${var.name}"
  image         = var.image != "" ? var.image : "${local.registry}/ripple:${var.image_tag}"
  bucket        = var.backup_bucket != "" ? var.backup_bucket : "${var.project_id}-${var.name}-backups"
  session_dev   = "${var.name}-session"
  network_tag   = "${var.name}-web"
  turn_tag      = "${var.name}-turn"
  apis          = ["compute.googleapis.com", "storage.googleapis.com", "artifactregistry.googleapis.com", "iam.googleapis.com", "logging.googleapis.com"]
}

resource "google_project_service" "apis" {
  for_each           = var.manage_apis ? toset(local.apis) : toset([])
  service            = each.value
  disable_on_destroy = false
}

# ---------- identity ----------
resource "google_service_account" "vm" {
  account_id   = "${var.name}-vm"
  display_name = "Ripple VM"
  depends_on   = [google_project_service.apis]
}

resource "google_project_iam_member" "log_writer" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.vm.email}"
}

resource "google_project_iam_member" "metric_writer" {
  project = var.project_id
  role    = "roles/monitoring.metricWriter"
  member  = "serviceAccount:${google_service_account.vm.email}"
}

# ---------- image registry ----------
resource "google_artifact_registry_repository" "ripple" {
  location      = var.region
  repository_id = var.name
  format        = "DOCKER"
  description   = "Ripple container images"
  labels        = var.labels

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = 10
    }
  }

  depends_on = [google_project_service.apis]
}

resource "google_artifact_registry_repository_iam_member" "vm_reader" {
  location   = google_artifact_registry_repository.ripple.location
  repository = google_artifact_registry_repository.ripple.name
  role       = "roles/artifactregistry.reader"
  member     = "serviceAccount:${google_service_account.vm.email}"
}

# ---------- backups ----------
resource "google_storage_bucket" "backups" {
  name                        = local.bucket
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false
  labels                      = var.labels

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      age = var.backup_retention_days
    }
    action {
      type = "Delete"
    }
  }

  lifecycle_rule {
    condition {
      days_since_noncurrent_time = var.backup_retention_days
      with_state                 = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.apis]
}

# The VM may write and read its own backups, nothing else in the project's storage.
resource "google_storage_bucket_iam_member" "vm_backups" {
  bucket = google_storage_bucket.backups.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.vm.email}"
}

# ---------- network ----------
resource "google_compute_address" "ripple" {
  name         = "${var.name}-ip"
  region       = var.region
  network_tier = "PREMIUM"
  depends_on   = [google_project_service.apis]
}

resource "google_compute_firewall" "web" {
  name          = "${var.name}-allow-web"
  network       = "default"
  direction     = "INGRESS"
  source_ranges = ["0.0.0.0/0"]
  target_tags   = [local.network_tag]

  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }
  allow {
    protocol = "udp"
    ports    = ["443"]
  }
  depends_on = [google_project_service.apis]
}

resource "google_compute_firewall" "ssh" {
  name          = "${var.name}-allow-ssh"
  network       = "default"
  direction     = "INGRESS"
  source_ranges = var.ssh_source_ranges
  target_tags   = [local.network_tag]

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
  depends_on = [google_project_service.apis]
}

resource "google_compute_firewall" "turn" {
  count         = var.enable_coturn ? 1 : 0
  name          = "${var.name}-allow-turn"
  network       = "default"
  direction     = "INGRESS"
  source_ranges = ["0.0.0.0/0"]
  target_tags   = [local.turn_tag]

  allow {
    protocol = "udp"
    ports    = ["3478", "${var.turn_min_port}-${var.turn_max_port}"]
  }
  allow {
    protocol = "tcp"
    ports    = ["3478"]
  }
  depends_on = [google_project_service.apis]
}

# ---------- storage ----------
resource "google_compute_resource_policy" "daily_snapshots" {
  count  = var.snapshot_retention_days > 0 ? 1 : 0
  name   = "${var.name}-session-daily"
  region = var.region

  snapshot_schedule_policy {
    schedule {
      daily_schedule {
        days_in_cycle = 1
        start_time    = "04:00"
      }
    }
    retention_policy {
      max_retention_days    = var.snapshot_retention_days
      on_source_disk_delete = "KEEP_AUTO_SNAPSHOTS"
    }
    snapshot_properties {
      labels = var.labels
    }
  }
  depends_on = [google_project_service.apis]
}

resource "google_compute_disk" "session" {
  name   = local.session_dev
  zone   = var.zone
  type   = "pd-balanced"
  size   = var.session_disk_gb
  labels = var.labels

  depends_on = [google_project_service.apis]
}

resource "google_compute_disk_resource_policy_attachment" "session" {
  count = var.snapshot_retention_days > 0 ? 1 : 0
  name  = google_compute_resource_policy.daily_snapshots[0].name
  disk  = google_compute_disk.session.name
  zone  = var.zone
}

# ---------- VM ----------
resource "google_compute_instance" "ripple" {
  name                      = "${var.name}-vm"
  machine_type              = var.machine_type
  zone                      = var.zone
  tags                      = var.enable_coturn ? [local.network_tag, local.turn_tag] : [local.network_tag]
  labels                    = var.labels
  allow_stopping_for_update = true

  boot_disk {
    initialize_params {
      image  = var.boot_image
      size   = 10
      type   = "pd-balanced"
      labels = var.labels
    }
  }

  attached_disk {
    source      = google_compute_disk.session.id
    device_name = local.session_dev
  }

  network_interface {
    network = "default"
    access_config {
      nat_ip       = google_compute_address.ripple.address
      network_tier = "PREMIUM"
    }
  }

  service_account {
    email  = google_service_account.vm.email
    scopes = ["cloud-platform"] # access is bounded by the IAM bindings above, not by scopes
  }

  shielded_instance_config {
    enable_secure_boot          = true
    enable_vtpm                 = true
    enable_integrity_monitoring = true
  }

  metadata = {
    enable-oslogin         = "TRUE"
    block-project-ssh-keys = "TRUE"
  }

  # Runs as root on every boot; idempotent. Secrets are generated on the VM, never passed in here.
  metadata_startup_script = templatefile("${path.module}/startup.sh.tftpl", {
    domain          = var.domain
    image           = local.image
    registry_host   = "${var.region}-docker.pkg.dev"
    session_device  = local.session_dev
    relays          = join(",", var.relays)
    enable_coturn   = var.enable_coturn
    turn_min_port   = var.turn_min_port
    turn_max_port   = var.turn_max_port
    external_ip     = google_compute_address.ripple.address
    bucket          = google_storage_bucket.backups.name
    backup_calendar = var.backup_on_calendar
    compose_yml     = file("${path.module}/../docker-compose.yml")
    caddyfile       = file("${path.module}/../Caddyfile")
    backup_sh       = file("${path.module}/../gcs-backup.sh")
  })

  depends_on = [
    google_storage_bucket_iam_member.vm_backups,
    google_artifact_registry_repository_iam_member.vm_reader,
    google_project_iam_member.log_writer,
  ]
}
