variable "account_id" {
  type        = string
  description = "Cloudflare account that owns the workers"
  sensitive   = true

  validation {
    condition     = can(regex("^[0-9a-f]{32}$", var.account_id))
    error_message = "account_id must be the 32 character Cloudflare account id."
  }
}

variable "zone_id" {
  type      = string
  sensitive = true

  validation {
    condition     = can(regex("^[0-9a-f]{32}$", var.zone_id))
    error_message = "zone_id must be the 32 character Cloudflare zone id."
  }
}
