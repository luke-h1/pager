import type { ExportedHandler } from '@cloudflare/workers-types';
import { shopEventsFromTraces } from './events';
import type { ShopEvent } from '@pager/common';

const worker: ExportedHandler<Env> = {
  async fetch(): Promise<Response> {
    return new Response(null, { status: 404 });
  },
  async tail(events, env): Promise<void> {
    const shopEvents = shopEventsFromTraces(events);
    if (shopEvents.length === 0) {
      return;
    }

    await env.EVENTS.sendBatch(shopEvents.map((body: ShopEvent) => ({ body })));
  },
};

export default worker;
