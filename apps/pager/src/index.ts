import { getAgentByName } from 'agents';
import type { ShopEvent } from '@pager/common';
import type { ExportedHandler } from '@cloudflare/workers-types';
import { deliverQueue } from './handlers/consumer.ts';
import { handleFetch } from './handlers/fetch.ts';
import { Room } from './room/room.ts';
import { IncidentWorkflow } from './workflow.ts';

const worker: ExportedHandler<Env, ShopEvent> = {
  async fetch(request, env): Promise<Response> {
    // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- Worker Request must reach routeAgentRequest for WebSocket upgrades
    return handleFetch(request, env);
  },
  async queue(batch, env): Promise<void> {
    await deliverQueue(batch.messages, {
      room(roomId: string) {
        return {
          async ingest(events: ShopEvent[]): Promise<void> {
            const room = await getAgentByName<Env, Room>(env.Room, roomId);
            await room.ingest(events);
          },
        };
      },
    });
  },
};

export { IncidentWorkflow, Room };

export default worker;
