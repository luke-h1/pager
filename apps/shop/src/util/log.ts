import type { Release } from '@pager/common';

export function logShop(release: Release, route: string, status: number): void {
  console.log(JSON.stringify({ release, route, status }));
}
