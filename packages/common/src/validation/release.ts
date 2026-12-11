import { z } from 'zod';
import { faults, releases } from '../types/release.ts';
import type { Release } from '../types/release.ts';

export const releaseSchema = z.enum(releases);

export const faultSchema = z.enum(faults);

export function isRelease(value: string | null): value is Release {
  return releaseSchema.safeParse(value).success;
}
