import { z } from 'zod';
import type { MetricsMessage } from '../types/metrics.ts';
import { releaseSchema } from './release.ts';

const metricsBucketSchema = z.strictObject({
  at: z.number(),
  ok: z.int().nonnegative(),
  p95Ms: z.number().nonnegative(),
  release: releaseSchema,
  status4xx: z.int().nonnegative(),
  status5xx: z.int().nonnegative(),
});

export const metricsMessageSchema = z.strictObject({
  bucket: metricsBucketSchema,
  type: z.literal('metrics'),
});

export function parseMetricsMessage(json: string): MetricsMessage | null {
  try {
    const parsed = metricsMessageSchema.safeParse(JSON.parse(json));
    if (!parsed.success) {
      return null;
    }

    return parsed.data;
  } catch {
    return null;
  }
}
