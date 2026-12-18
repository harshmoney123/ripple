output "static_ip" {
  description = "Point an A record for var.domain at this address."
  value       = google_compute_address.ripple.address
}

output "url" {
  value = "https://${var.domain}"
}

output "instance" {
  value = google_compute_instance.ripple.name
}

output "zone" {
  value = var.zone
}

output "backup_bucket" {
  value = google_storage_bucket.backups.name
}

output "image" {
  description = "Container image the VM runs."
  value       = local.image
}

output "registry" {
  description = "Push target for `provision.sh build`."
  value       = local.registry
}

output "token_command" {
  description = "Prints the review token (generated on the VM at first boot; never in Terraform state)."
  value       = "gcloud compute ssh ${google_compute_instance.ripple.name} --zone ${var.zone} --tunnel-through-iap --command 'sudo cat /var/lib/ripple-session/.secrets/token'"
}
