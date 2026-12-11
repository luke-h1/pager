output "events_queue_name" {
  description = "Queue that carries shop events."
  value       = cloudflare_queue.events.queue_name
}

output "dead_letter_queue_name" {
  description = "Queue that receives shop events after the retries are exhausted."
  value       = cloudflare_queue.dead_letter.queue_name
}

output "worker_names" {
  description = "Production Worker names."
  value       = { for key, worker in cloudflare_worker.this : key => worker.name }
}

output "public_hostname" {
  value = cloudflare_workers_custom_domain.web.hostname
}

output "shop_tail_consumer" {
  description = "Worker that reads shop logs."
  value       = one(cloudflare_worker.this["shop"].tail_consumers).name
}
