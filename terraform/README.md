# Infrastructure

Terraform creates the production Cloudflare resources for Pager.

## Resources

- Queue `pager-events-production`.
- Dead letter queue `pager-events-dlq-production`.
- Worker `pager-shop-production`.
- Worker `pager-tail-production`.
- Worker `pager-pager-production`.
- Worker `pager-web-production`.
- Shop tail. The shop Worker sends its logs to the tail Worker.
- Workflow `pager-incident-production` on the pager Worker. The class name is `IncidentWorkflow`.
- Pager queue consumer `pager-events-dlq-production`.
- Hostname `pager.lhowsam.com` on the web Worker.

## Remote state

Terraform stores state in R2 bucket `pager-terraform-state` at key `production/terraform.tfstate`.
