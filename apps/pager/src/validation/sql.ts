import { z } from 'zod';

export const idempotencyRowSchema = z.object({
  method: z.string(),
  payload: z.string(),
  result_json: z.string(),
});

export const quotaRowSchema = z.object({
  count: z.number(),
});

export const countRowSchema = z.object({
  count: z.number(),
});

export const eventFloorRowSchema = z.object({
  at: z.number(),
});

export const incidentFixRowSchema = z.object({
  fix: z.string().nullable(),
  summary: z.string().nullable(),
});

export const incidentHistoryRowSchema = z.object({
  fix: z.string().nullable().optional(),
  id: z.string(),
  postmortem: z.string().nullable().optional(),
  resolved_at: z.number().nullable().optional(),
  started_at: z.number(),
  summary: z.string().nullable().optional(),
});
