import type { Release, ShopEvent } from '@pager/common';
import type { ReleaseCache } from '../util/releaseCache';

export interface IncomingShopRequest {
  headers: Headers;
  method: string;
  url: string;
}

export interface ShopCaller {
  fetch(request: Request): Promise<Response>;
}

export interface ShopProxy {
  allow: (roomId: string) => Promise<boolean>;
  cache: ReleaseCache;
  eventId: () => string;
  ingest: (event: ShopEvent) => Promise<void>;
  jitterMs: () => number;
  lookup: (roomId: string) => Promise<Release>;
  now: () => number;
  shop: ShopCaller;
}
