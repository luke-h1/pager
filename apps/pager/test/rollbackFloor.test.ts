import { describe, expect, test } from 'vitest';
import type { ShopEvent } from '@pager/common';
import { eventsAfter } from '../src/room/dedupe.ts';
import { Traffic } from '../src/room/metrics.ts';
import { eventFloorAfterRollback } from '../src/util/releaseCache.ts';

const now = 20_000;

function event(at: number, wallTimeMs: number): ShopEvent {
  return {
    eventId: `e-${at}-${wallTimeMs}`,
    eventTimestamp: at,
    exceptions: [],
    firstLogLine: null,
    outcome: 'ok',
    roomId: 'demo',
    route: '/cart',
    status: 200,
    wallTimeMs,
  };
}

describe('rollback event floor', () => {
  test('keeps every event before a rollback has happened', () => {
    const kept = eventsAfter([event(now, 3_000)], 0);

    expect(kept).toHaveLength(1);
  });

  test('drops in-flight slow requests that would reopen the incident', () => {
    const floor = eventFloorAfterRollback(now);
    const inFlight = Array.from({ length: 10 }, (_, index) =>
      event(now - 4_000 + index * 400, 3_000),
    );
    const staleCache = event(now + 500, 3_000);
    const traffic = new Traffic();
    for (const item of eventsAfter([...inFlight, staleCache], floor)) {
      traffic.record(item);
    }

    expect(traffic.detect(now + 5_000)).toBeNull();
  });

  test('those same in-flight requests detect when they are still counted', () => {
    const traffic = new Traffic();
    for (let index = 0; index < 10; index += 1) {
      traffic.record(event(now - 4_000 + index * 400, 3_000));
    }

    expect(traffic.detect(now + 5_000)).not.toBeNull();
  });
});
