import type { Release } from './release';

export interface MetricsBucket {
  at: number;
  ok: number;
  p95Ms: number;
  release: Release;
  status4xx: number;
  status5xx: number;
}

export interface MetricsMessage {
  bucket: MetricsBucket;
  type: 'metrics';
}

export type ServerMessage = MetricsMessage;
