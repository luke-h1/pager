import type { Release } from '@pager/common';

export const releaseTtlMs = 1000;
export const releaseJitterMaxMs = 250;

interface ReleaseEntry {
  expiresAt: number;
  release: Release;
}

export function releaseJitterMs(random: number): number {
  return Math.floor(random * (releaseJitterMaxMs + 1));
}

// A request can still be served the old release until its cache entry expires.
export function eventFloorAfterRollback(now: number): number {
  return now + releaseTtlMs + releaseJitterMaxMs;
}

export class ReleaseCache {
  private readonly entries = new Map<string, ReleaseEntry>();
  private readonly flights = new Map<string, Promise<Release>>();

  read(
    roomId: string,
    now: number,
    lookup: (roomId: string) => Promise<Release>,
    jitterMs: number,
  ): Promise<Release> {
    const cached = this.entries.get(roomId);
    if (cached !== undefined && now < cached.expiresAt) {
      return Promise.resolve(cached.release);
    }

    const flight = this.flights.get(roomId);
    if (flight !== undefined) {
      return flight;
    }

    const pending = lookup(roomId)
      .then(release => {
        this.entries.set(roomId, {
          expiresAt: now + releaseTtlMs + jitterMs,
          release,
        });
        return release;
      })
      .finally(() => {
        this.flights.delete(roomId);
      });
    this.flights.set(roomId, pending);
    return pending;
  }
}
