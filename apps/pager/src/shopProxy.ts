import {
  parseBrowserShopPath,
  internalShopPath,
  shopReleaseHeader,
  pagerEventIdHeader,
} from '@pager/common';
import type { ShopEvent, ShopRoute } from '@pager/common';
import type { IncomingShopRequest, ShopProxy } from './types/shopProxy';

function exceptionsFor(
  route: ShopRoute,
  status: number,
): ShopEvent['exceptions'] {
  if (status === 429) {
    return [
      {
        message: 'shop rate limit rejected the request',
        name: 'TooManyRequests',
      },
    ];
  }

  if (status < 500) {
    return [];
  }

  if (route === '/checkout') {
    return [
      {
        message: 'checkout rejected the payment',
        name: 'CheckoutFailed',
      },
    ];
  }

  return [
    {
      message: 'shop returned an error',
      name: 'ShopError',
    },
  ];
}

function shopEvent(args: {
  eventId: string;
  eventTimestamp: number;
  roomId: string;
  route: ShopRoute;
  status: number;
  wallTimeMs: number;
}): ShopEvent {
  return {
    eventId: args.eventId,
    eventTimestamp: args.eventTimestamp,
    exceptions: exceptionsFor(args.route, args.status),
    firstLogLine: null,
    outcome: args.status >= 500 ? 'exception' : 'ok',
    roomId: args.roomId,
    route: args.route,
    status: args.status,
    wallTimeMs: args.wallTimeMs,
  };
}

async function ingestProxied(args: {
  eventId: string;
  proxy: ShopProxy;
  roomId: string;
  route: ShopRoute;
  started: number;
  status: number;
}): Promise<void> {
  await args.proxy.ingest(
    shopEvent({
      eventId: args.eventId,
      eventTimestamp: args.started,
      roomId: args.roomId,
      route: args.route,
      status: args.status,
      wallTimeMs: Math.max(0, args.proxy.now() - args.started),
    }),
  );
}

async function fetchShop(
  request: IncomingShopRequest,
  proxy: ShopProxy,
  roomId: string,
  route: ShopRoute,
  release: string,
): Promise<Response> {
  const url = new URL(request.url);
  url.pathname = internalShopPath({ roomId, route });

  const eventId = proxy.eventId();
  const headers = new Headers(request.headers);
  headers.set(shopReleaseHeader, release);
  headers.set(pagerEventIdHeader, eventId);

  const started = proxy.now();
  try {
    const response = await proxy.shop.fetch(
      new Request(url, { headers, method: request.method }),
    );
    await ingestProxied({
      eventId,
      proxy,
      roomId,
      route,
      started,
      status: response.status,
    });
    return response;
  } catch {
    await ingestProxied({
      eventId,
      proxy,
      roomId,
      route,
      started,
      status: 500,
    });
    return new Response(null, { status: 500 });
  }
}

export async function proxyShop(
  request: IncomingShopRequest,
  proxy: ShopProxy,
): Promise<Response | null> {
  const parsed = parseBrowserShopPath(new URL(request.url).pathname);
  if (parsed === null) {
    return null;
  }

  if (!(await proxy.allow(parsed.roomId))) {
    return new Response(null, { status: 429 });
  }

  const release = await proxy.cache.read(
    parsed.roomId,
    proxy.now(),
    proxy.lookup,
    proxy.jitterMs(),
  );

  return fetchShop(request, proxy, parsed.roomId, parsed.route, release);
}
