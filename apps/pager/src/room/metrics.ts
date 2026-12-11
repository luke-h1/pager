import type {
  MetricsBucket,
  MetricsMessage,
  Release,
  ShopEvent,
} from '@pager/common';
import type { Detection } from '../types/metrics.ts';

const windowMs = 60_000;
const frameGapMs = 1_000;
const detectWindowMs = 10_000;
const minimumRequests = 10;
const rateLimit = 0.2;
const slowMs = 2_000;

interface RouteCount {
  durations: number[];
  errorMessage: string;
  errorName: string;
  status429: number;
  status5xx: number;
}

interface TrafficBucket {
  at: number;
  durations: number[];
  ok: number;
  routes: Map<string, RouteCount>;
  status429: number;
  status4xx: number;
  status5xx: number;
}

interface WindowTotals {
  durations: number[];
  requests: number;
  routes: Map<string, RouteCount>;
  status429: number;
  status5xx: number;
}

function secondOf(timestamp: number): number {
  return Math.floor(timestamp / 1_000) * 1_000;
}

function emptyRoute(): RouteCount {
  return {
    durations: [],
    errorMessage: '',
    errorName: '',
    status429: 0,
    status5xx: 0,
  };
}

function emptyBucket(at: number): TrafficBucket {
  return {
    at,
    durations: [],
    ok: 0,
    routes: new Map(),
    status429: 0,
    status4xx: 0,
    status5xx: 0,
  };
}

function routeCount(bucket: TrafficBucket, route: string): RouteCount {
  const existing = bucket.routes.get(route);
  if (existing !== undefined) {
    return existing;
  }

  const created = emptyRoute();
  bucket.routes.set(route, created);
  return created;
}

export function percentile95(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.ceil(0.95 * sorted.length) - 1;
  return sorted[index] ?? 0;
}

function addRoute(
  routes: Map<string, RouteCount>,
  route: string,
  stats: RouteCount,
): void {
  const existing = routes.get(route);
  if (existing === undefined) {
    routes.set(route, {
      durations: [...stats.durations],
      errorMessage: stats.errorMessage,
      errorName: stats.errorName,
      status429: stats.status429,
      status5xx: stats.status5xx,
    });
    return;
  }

  existing.durations.push(...stats.durations);
  existing.status429 += stats.status429;
  existing.status5xx += stats.status5xx;
  if (stats.errorName !== '') {
    existing.errorName = stats.errorName;
    existing.errorMessage = stats.errorMessage;
  }
}

function dominantRoute(
  routes: ReadonlyMap<string, RouteCount>,
  count: (stats: RouteCount) => number,
): string {
  let bestRoute = '';
  let bestCount = -1;
  for (const [route, stats] of routes) {
    const value = count(stats);
    if (value > bestCount) {
      bestRoute = route;
      bestCount = value;
    }
  }

  return bestRoute;
}

function slowestRoute(routes: ReadonlyMap<string, RouteCount>): string {
  let bestRoute = '';
  let bestP95 = -1;
  for (const [route, stats] of routes) {
    const p95 = percentile95(stats.durations);
    if (p95 > bestP95) {
      bestRoute = route;
      bestP95 = p95;
    }
  }

  return bestRoute;
}

function addStatus(bucket: TrafficBucket, event: ShopEvent): void {
  const route = routeCount(bucket, event.route);
  bucket.durations.push(event.wallTimeMs);
  route.durations.push(event.wallTimeMs);
  const exception = event.exceptions[0];
  if (exception !== undefined) {
    route.errorName = exception.name;
    route.errorMessage = exception.message;
  }

  if (event.status >= 500) {
    bucket.status5xx += 1;
    route.status5xx += 1;
    return;
  }

  if (event.status === 429) {
    bucket.status429 += 1;
    bucket.status4xx += 1;
    route.status429 += 1;
    return;
  }

  if (event.status >= 400) {
    bucket.status4xx += 1;
    return;
  }

  bucket.ok += 1;
}

export class Traffic {
  private readonly buckets = new Map<number, TrafficBucket>();
  private dirty = false;
  private lastSentAt = -frameGapMs;

  record(event: ShopEvent): void {
    const at = secondOf(event.eventTimestamp);
    const bucket = this.buckets.get(at) ?? emptyBucket(at);
    addStatus(bucket, event);
    this.buckets.set(at, bucket);
    this.dirty = true;
    const oldest = at - windowMs;
    for (const key of this.buckets.keys()) {
      if (key < oldest) {
        this.buckets.delete(key);
      }
    }
  }

  needsFlush(now: number): boolean {
    return this.dirty && now - this.lastSentAt < frameGapMs;
  }

  frame(now: number, release: Release): MetricsMessage | null {
    if (!this.dirty || now - this.lastSentAt < frameGapMs) {
      return null;
    }

    if (this.newest() === null) {
      return null;
    }

    this.dirty = false;
    this.lastSentAt = now;
    return {
      bucket: toMetrics(this.buckets, now, release),
      type: 'metrics',
    };
  }

  detect(now: number): Detection | null {
    const totals = this.window(now);
    if (totals.requests < minimumRequests) {
      return null;
    }

    if (totals.status5xx / totals.requests > rateLimit) {
      const route = dominantRoute(totals.routes, stats => stats.status5xx);
      const stats = totals.routes.get(route);
      return {
        errorMessage: stats?.errorMessage ?? '',
        errorName: stats?.errorName ?? '',
        route,
        status: 500,
      };
    }

    if (percentile95(totals.durations) > slowMs) {
      return {
        errorMessage: '',
        errorName: '',
        route: slowestRoute(totals.routes),
        status: 200,
      };
    }

    if (totals.status429 / totals.requests > rateLimit) {
      const route = dominantRoute(totals.routes, stats => stats.status429);
      const stats = totals.routes.get(route);
      const errorMessage = stats?.errorMessage ?? '';
      const errorName = stats?.errorName ?? '';
      return {
        errorMessage:
          errorMessage === ''
            ? 'shop rate limit rejected the request'
            : errorMessage,
        errorName: errorName === '' ? 'TooManyRequests' : errorName,
        route,
        status: 429,
      };
    }

    return null;
  }

  recovered(now: number): boolean {
    const totals = this.window(now);
    if (totals.requests < minimumRequests) {
      return false;
    }

    return (
      totals.status5xx / totals.requests <= rateLimit &&
      totals.status429 / totals.requests <= rateLimit &&
      percentile95(totals.durations) <= slowMs
    );
  }

  reset(): void {
    this.buckets.clear();
    this.dirty = false;
  }

  rates(now: number) {
    const totals = this.window(now);
    if (totals.requests === 0) {
      return { errorRate: 0, p95Ms: 0, requests: 0 };
    }

    return {
      errorRate: totals.status5xx / totals.requests,
      p95Ms: percentile95(totals.durations),
      requests: totals.requests,
    };
  }

  private newest(): TrafficBucket | null {
    let newest: TrafficBucket | null = null;
    for (const bucket of this.buckets.values()) {
      if (newest === null || bucket.at > newest.at) {
        newest = bucket;
      }
    }

    return newest;
  }

  private window(now: number): WindowTotals {
    const totals: WindowTotals = {
      durations: [],
      requests: 0,
      routes: new Map(),
      status429: 0,
      status5xx: 0,
    };
    for (const bucket of this.buckets.values()) {
      if (bucket.at < now - detectWindowMs || bucket.at > now) {
        continue;
      }

      totals.durations.push(...bucket.durations);
      totals.requests += bucket.ok + bucket.status4xx + bucket.status5xx;
      totals.status429 += bucket.status429;
      totals.status5xx += bucket.status5xx;
      for (const [route, stats] of bucket.routes) {
        addRoute(totals.routes, route, stats);
      }
    }

    return totals;
  }
}

function toMetrics(
  buckets: ReadonlyMap<number, TrafficBucket>,
  now: number,
  release: Release,
): MetricsBucket {
  let at = secondOf(now);
  let ok = 0;
  let status4xx = 0;
  let status5xx = 0;
  const durations: number[] = [];
  for (const bucket of buckets.values()) {
    if (bucket.at < now - detectWindowMs || bucket.at > now) {
      continue;
    }

    if (bucket.at > at) {
      at = bucket.at;
    }

    durations.push(...bucket.durations);
    const slow =
      percentile95(bucket.durations) > slowMs &&
      bucket.status4xx === 0 &&
      bucket.status5xx === 0;
    if (slow) {
      status5xx += bucket.ok;
    } else {
      ok += bucket.ok;
      status5xx += bucket.status5xx;
    }

    status4xx += bucket.status4xx;
  }

  return {
    at,
    ok,
    p95Ms: percentile95(durations),
    release,
    status4xx,
    status5xx,
  };
}
