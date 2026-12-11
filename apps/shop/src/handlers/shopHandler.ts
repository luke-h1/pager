import {
  badDeployRelease,
  isRelease,
  rateLimitRelease,
  readShopRoute,
  shopReleaseHeader,
} from '@pager/common';
import type { ShopClock, ShopHandler } from '../types/shop';
import { delayFor } from '../util/delay';
import { logShop } from '../util/log';

export function shopHandler(clock: ShopClock): ShopHandler {
  return {
    async fetch(request: Request): Promise<Response> {
      const release = request.headers.get(shopReleaseHeader);
      const route = readShopRoute(new URL(request.url).pathname);

      if (!isRelease(release) || route === null) {
        return new Response(null, {
          status: 404,
          statusText: 'release not found',
        });
      }

      if (release === badDeployRelease && route === '/checkout') {
        logShop(release, route, 500);
        return Response.json(
          {
            error: 'CheckoutFailed',
            message: 'checkout rejected the payment',
          },
          { status: 500 },
        );
      }

      if (release === rateLimitRelease && clock.random() < 0.4) {
        logShop(release, route, 429);
        return Response.json({ limited: true }, { status: 429 });
      }

      const delayMs = delayFor(release, route, clock.random);
      await clock.sleep(delayMs);

      logShop(release, route, 200);
      return Response.json({ ok: true, release, route });
    },
  };
}
