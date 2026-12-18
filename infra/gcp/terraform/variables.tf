variable "project_id" {
  description = "GCP project to deploy into."
  type        = string
}

variable "region" {
  description = "Region for the static IP, bucket and Artifact Registry repository."
  type        = string
  default     = "us-central1"
}

variable "zone" {
  description = "Zone for the VM and its session disk."
  type        = string
  default     = "us-central1-a"
}

variable "name" {
  description = "Prefix for every resource name."
  type        = string
  default     = "ripple"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,20}$", var.name))
    error_message = "name: lowercase letters, digits and dashes, 2-21 chars, starting with a letter."
  }
}

variable "domain" {
  description = "Public hostname Caddy serves (an A record must point at the static IP output)."
  type        = string
}

variable "machine_type" {
  description = "VM size. e2-small is enough for one room."
  type        = string
  default     = "e2-small"
}

variable "boot_image" {
  description = "Boot image for the VM."
  type        = string
  default     = "debian-cloud/debian-12"
}

variable "session_disk_gb" {
  description = "Size of the persistent session disk (events, boards, cards, room snapshot)."
  type        = number
  default     = 10
}

variable "image" {
  description = "Full container image reference. Empty: the Artifact Registry repository this module creates, at image_tag."
  type        = string
  default     = ""
}

variable "image_tag" {
  description = "Tag used when image is empty."
  type        = string
  default     = "latest"
}

variable "relays" {
  description = "Optional Nostr relay URLs for WebRTC signalling (RIPPLE_RELAY). Empty: the canvas default list."
  type        = list(string)
  default     = []
}

variable "enable_coturn" {
  description = "Run the coturn TURN relay (compose profile `turn`) and open its ports."
  type        = bool
  default     = false
}

variable "turn_min_port" {
  type    = number
  default = 49160
}

variable "turn_max_port" {
  type    = number
  default = 49200
}

variable "ssh_source_ranges" {
  description = "Who may reach port 22. Default: Google IAP TCP forwarding only (gcloud compute ssh --tunnel-through-iap)."
  type        = list(string)
  default     = ["35.235.240.0/20"]
}

variable "backup_bucket" {
  description = "Backup bucket name. Empty: <project_id>-<name>-backups."
  type        = string
  default     = ""
}

variable "backup_retention_days" {
  description = "Delete backup archives (and noncurrent versions) after this many days."
  type        = number
  default     = 30
}

variable "backup_on_calendar" {
  description = "systemd OnCalendar expression for the GCS backup timer."
  type        = string
  default     = "*-*-* 03:17:00 UTC"
}

variable "snapshot_retention_days" {
  description = "Daily persistent-disk snapshots of the session disk are kept this long (0 disables the schedule)."
  type        = number
  default     = 7
}

variable "manage_apis" {
  description = "Enable the compute, storage, Artifact Registry and IAM APIs from Terraform."
  type        = bool
  default     = true
}

variable "labels" {
  description = "Labels applied to every labelable resource."
  type        = map(string)
  default     = { app = "ripple" }
}
