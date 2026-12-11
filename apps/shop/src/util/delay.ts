import { slowUpstreamRelease } from '@pager/common';
import type { Release, ShopRoute } from '@pager/common';

export function healthyDelay(random: () => number): number {
  return 20 + Math.floor(random() * 61);
}

export function delayFor(
  release: Release,
  route: ShopRoute,
  random: () => number,
): number {
  if (
    release === slowUpstreamRelease &&
    (route === '/cart' || route === '/checkout')
  ) {
    return 3000;
  }

  return healthyDelay(random);
}
