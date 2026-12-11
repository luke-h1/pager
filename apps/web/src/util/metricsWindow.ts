import type { MetricsBucket, Release } from '@pager/common';

export const metricsWindowLimit = 60;

export interface ChartPoint {
  at: number;
  errorRate: number;
  release: Release;
  successRate: number;
}

export function errorRate(bucket: MetricsBucket): number {
  const total = bucket.ok + bucket.status4xx + bucket.status5xx;
  if (total === 0) {
    return 0;
  }

  return (bucket.status4xx + bucket.status5xx) / total;
}

export function successRate(bucket: MetricsBucket): number {
  const total = bucket.ok + bucket.status4xx + bucket.status5xx;
  if (total === 0) {
    return 0;
  }

  return bucket.ok / total;
}

export function appendBucket(
  buckets: readonly MetricsBucket[],
  bucket: MetricsBucket,
): MetricsBucket[] {
  const withoutDup = buckets.filter(item => item.at !== bucket.at);
  return [...withoutDup, bucket]
    .sort((left, right) => left.at - right.at)
    .slice(-metricsWindowLimit);
}

export function chartPoints(buckets: readonly MetricsBucket[]): ChartPoint[] {
  return buckets.map(bucket => ({
    at: bucket.at,
    errorRate: errorRate(bucket),
    release: bucket.release,
    successRate: successRate(bucket),
  }));
}

export function releaseMarkAts(points: readonly ChartPoint[]): number[] {
  const marks: number[] = [];
  let previous: Release | null = null;
  for (const point of points) {
    if (previous !== null && point.release !== previous) {
      marks.push(point.at);
    }

    previous = point.release;
  }

  return marks;
}
