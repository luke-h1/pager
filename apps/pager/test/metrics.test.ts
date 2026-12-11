import { describe, expect, test } from 'vitest';
import { healthyRelease } from '@pager/common';
import type { ShopEvent } from '@pager/common';
import { Traffic } from '../src/room/metrics.ts';

const start = 1_700_000_000_000;

function event(at: number, status: number, wallTimeMs = 40): ShopEvent {
  return {
    eventId: `e-${at}-${status}-${wallTimeMs}`,
    eventTimestamp: at,
    exceptions: [],
    firstLogLine: null,
    outcome: status >= 500 ? 'exception' : 'ok',
    roomId: 'demo',
    route: '/checkout',
    status,
    wallTimeMs,
  };
}

function rateOf(traffic: Traffic, at: number): number {
  const frame = traffic.frame(at, healthyRelease);
  const bucket = frame?.bucket;
  if (bucket === undefined) {
    return -1;
  }

  const total = bucket.ok + bucket.status4xx + bucket.status5xx;
  if (total === 0) {
    return 0;
  }

  return (bucket.status4xx + bucket.status5xx) / total;
}

describe('traffic error rate', () => {
  test('stays at zero while every request succeeds', () => {
    const traffic = new Traffic();
    for (let second = 0; second < 10; second += 1) {
      traffic.record(event(start + second * 1000, 200));
    }

    expect(rateOf(traffic, start + 9_000)).toBe(0);
  });

  test('climbs across the window as checkout errors arrive', () => {
    const traffic = new Traffic();
    for (let second = 0; second < 10; second += 1) {
      traffic.record(event(start + second * 1000, 200));
    }

    expect(rateOf(traffic, start + 9_000)).toBe(0);

    traffic.record(event(start + 10_000, 500));
    const first = rateOf(traffic, start + 10_000);

    traffic.record(event(start + 11_000, 500));
    const second = rateOf(traffic, start + 11_000);

    expect(first).toBeGreaterThan(0);

    expect(second).toBeGreaterThan(first);
  });

  test('counts a slow checkout as an error in the live window', () => {
    const traffic = new Traffic();
    traffic.record(event(start, 200, 3_000));

    expect(rateOf(traffic, start)).toBe(1);
  });
});
