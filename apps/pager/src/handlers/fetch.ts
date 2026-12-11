import { getAgentByName, routeAgentRequest } from 'agents';
import type { Release, ShopEvent } from '@pager/common';
import { ReleaseCache, releaseJitterMs } from '../util/releaseCache';
import type { Room } from '../room/room';
import { proxyShop } from '../shopProxy';

const releaseCache = new ReleaseCache();

async function lookupRelease(env: Env, roomId: string): Promise<Release> {
  const room = await getAgentByName<Env, Room>(env.Room, roomId);
  return room.currentRelease();
}

async function allowShop(env: Env, roomId: string): Promise<boolean> {
  const room = await getAgentByName<Env, Room>(env.Room, roomId);
  return room.takeShopSlot();
}

async function ingestShop(env: Env, event: ShopEvent): Promise<void> {
  const room = await getAgentByName<Env, Room>(env.Room, event.roomId);
  await room.ingest([event]);
}

export async function handleFetch(
  request: Request,
  env: Env,
): Promise<Response> {
  const proxied = await proxyShop(request, {
    allow: roomId => allowShop(env, roomId),
    cache: releaseCache,
    eventId: () => crypto.randomUUID(),
    ingest: event => ingestShop(env, event),
    jitterMs: () => releaseJitterMs(Math.random()),
    lookup: roomId => lookupRelease(env, roomId),
    now: () => Date.now(),
    shop: env.SHOP,
  });
  if (proxied !== null) {
    return proxied;
  }

  const routed = await routeAgentRequest(request, env);
  if (routed !== null) {
    return routed;
  }

  return new Response(null, { status: 404 });
}
