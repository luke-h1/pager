# AI powered deploy rollbacks with Cloudflare

Pager is a monitoring platform for a mock e-commerce shop. Ship a bad release, watch the error rate climb, and roll it back yourself or let the agent do it. Chat answers from the room's own incident memory. Currently not deployed because it would exhaust my cloudflare limits OR cost a lot of money to run if abused.

## Tech stack

Bun workspaces, TypeScript, Next.js, React, and StyleX. The app runs on Cloudflare Workers. Tests use Vitest. Lint and format use oxlint and oxfmt. Terraform manages the production Cloudflare resources.

## Get started

Requires [Bun](https://bun.sh) 1.3.14+, Node 22+, and a Cloudflare account. Nothing here is tied to one account.

Shop, the room, queues, and the UI run on your machine. The AI side of this project calls Workers AI on the account you log in with. The first `bun run dev` builds the frontend, so give it a minute.

```bash
bun install
bunx wrangler login
bun run check # generate wrangler types and ensure project is ready to start
bun run dev
```

Open http://localhost:3100 and enter the demo room. Shop is on 3101, the tail worker on 3102, and the pager on 3103.

Refusing offensive or abusive requests is not implemented. A production deploy would refuse those before calling the model.

## Projects

| App          | What it is                                                    |
| ------------ | ------------------------------------------------------------- |
| `apps/web`   | Next.js UI. Landing page and the war room.                    |
| `apps/shop`  | Mock shop API. Healthy, bad, slow, and rate-limited releases. |
| `apps/tail`  | Turns shop traces into queue events.                          |
| `apps/pager` | The room. Incident memory, Ask, and rollback.                 |
| `apps/e2e`   | Browser tests against the running app.                        |

| Package           | What it is                                                     |
| ----------------- | -------------------------------------------------------------- |
| `packages/common` | Shared types, validation, and copy for the workers and the UI. |
| `packages/config` | Shared oxlint rules and TypeScript configs.                    |

## Cloudflare

| Product               | Where                                              | Why                                                                                                                                       |
| --------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Workers               | `apps/shop`, `apps/tail`, `apps/pager`, `apps/web` | Shop serves traffic. Tail turns traces into events. Pager runs the room. Web serves the UI.                                               |
| Durable Objects       | `Room` in pager with SQLite for persistence        | One object per room holds the release, the open incident, the timeline, and past incidents.                                               |
| Agents SDK            | `Room` extends `Agent`                             | The browser calls `ask`, `ship`, and `roll back` on the room. The room pushes state to every connected browser.                           |
| Workers AI            | Ask, and `IncidentWorkflow`                        | Llama 3.3 (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) answers from room memory and decides whether to roll back.                         |
| Workflows             | `IncidentWorkflow`                                 | After a fault: wait, read the room, ask the model and roll back if the fault is still open / if the agent thinks its a good idea to do so |
| Queues                | Tail produces, pager consumes                      | Shop events leave the request path. A dead-letter queue holds batches that fail.                                                          |
| Tail Workers          | Shop tails into `apps/tail`                        | Shop traces become queue messages without the shop having to call the pager worker itself.                                                |
| R2                    | `terraform/` state                                 | Terraform state lives in `pager-terraform-state`.                                                                                         |
| Workers Observability | All four workers                                   | Logs and traces are on, sampled at 100%.                                                                                                  |
