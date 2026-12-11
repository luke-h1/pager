resource "cloudflare_queue" "events" {
  account_id = var.account_id
  queue_name = local.events_queue
}

resource "cloudflare_queue" "dead_letter" {
  account_id = var.account_id
  queue_name = local.dead_letter_queue
}

resource "cloudflare_worker" "this" {
  for_each = local.workers

  account_id = var.account_id
  name       = local.worker_names[each.key]

  observability = local.observability

  subdomain = {
    enabled          = false
    previews_enabled = false
  }

  tail_consumers = [
    for key in each.value.tail_consumers : {
      name = local.worker_names[key]
    }
  ]
}

resource "cloudflare_workflow" "incident" {
  account_id    = var.account_id
  workflow_name = local.workflow_name
  class_name    = "IncidentWorkflow"
  script_name   = cloudflare_worker.this["pager"].name
}

resource "cloudflare_queue_consumer" "events" {
  account_id        = var.account_id
  queue_id          = cloudflare_queue.events.id
  type              = "worker"
  script_name       = cloudflare_worker.this["pager"].name
  dead_letter_queue = cloudflare_queue.dead_letter.queue_name

  settings = {
    batch_size       = 100
    max_retries      = 3
    max_wait_time_ms = 1000
  }
}

resource "cloudflare_workers_custom_domain" "web" {
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = local.public_hostname
  service    = cloudflare_worker.this["web"].name
  enabled    = true
}
