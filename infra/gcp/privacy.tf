# No live legal notice or cross-border VIN lookup until explicitly reviewed.
# Company street address is supplied at runtime only, not committed to source.
variable "legal_notice_enabled" {
  type    = bool
  default = false
}
variable "legal_notice_reviewed" {
  type    = bool
  default = false
}
variable "legal_registered_office" {
  type      = string
  sensitive = true
  default   = ""
}
variable "account_privacy_verified" {
  type    = bool
  default = false
}
variable "nhtsa_lookup_enabled" {
  type    = bool
  default = false
}
variable "nhtsa_transfer_reviewed" {
  type    = bool
  default = false
}
