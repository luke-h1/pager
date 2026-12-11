locals {
  events_queue      = "pager-events-production"
  dead_letter_queue = "pager-events-dlq-production"
  workflow_name     = "pager-incident-production"
  public_hostname   = "pager.lhowsam.com"

  observability = {
    enabled = true
    logs = {
      enabled            = true
      head_sampling_rate = 1
    }
    traces = {
      enabled            = true
      head_sampling_rate = 1
    }
  }

  workers = {
    pager = {
      tail_consumers = []
    }
    shop = {
      tail_consumers = ["tail"]
    }
    tail = {
      tail_consumers = []
    }
    web = {
      tail_consumers = []
    }
  }

  worker_names = {
    for key, _worker in local.workers : key => "pager-${key}-production"
  }
}
