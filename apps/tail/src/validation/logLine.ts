import { z } from 'zod';
import type { TraceLog } from '@cloudflare/workers-types';

export const logLineSchema = z.array(z.string());

export function firstLogLine(logs: readonly TraceLog[]): string | null {
  const entry = logs[0];

  if (entry === undefined) {
    return null;
  }

  const parsed = logLineSchema.safeParse(entry.message);
  if (!parsed.success) {
    return null;
  }

  return parsed.data[0] ?? null;
}
