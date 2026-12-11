import { z } from 'zod';
import { agentModes } from '../types/rpc.ts';
import { faultSchema, releaseSchema } from './release.ts';
import type {
  AskArgs,
  AskResult,
  BreakItArgs,
  BreakItResult,
  ResolveArgs,
  ResolveResult,
  RollbackArgs,
  RollbackResult,
} from '../types/rpc.ts';
import { incidentStatuses, timelineKinds } from '../types/room.ts';

const idempotencyKeySchema = z.uuid();

export const askTextMaxLength = 2000;

export const breakItArgsSchema = z.strictObject({
  agent: z.enum(agentModes).default('off'),
  idempotencyKey: idempotencyKeySchema,
  kind: faultSchema,
});

export const rollbackArgsSchema = z.strictObject({
  expectedReleaseVersion: z.int().nonnegative(),
  idempotencyKey: idempotencyKeySchema,
});

export const askArgsSchema = z.strictObject({
  idempotencyKey: idempotencyKeySchema,
  text: z.string().trim().min(1).max(askTextMaxLength),
});

export const resolveArgsSchema = z.strictObject({
  idempotencyKey: idempotencyKeySchema,
  incidentId: z.string().min(1).max(128),
});

export function parseBreakItArgs(value: BreakItArgs): BreakItArgs {
  const parsed = breakItArgsSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error('invalid breakIt');
  }

  return parsed.data;
}

export function parseRollbackArgs(value: RollbackArgs): RollbackArgs {
  const parsed = rollbackArgsSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error('invalid rollback');
  }

  return parsed.data;
}

export function parseAskArgs(value: AskArgs): AskArgs {
  const parsed = askArgsSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error('invalid ask');
  }

  return parsed.data;
}

export function parseResolveArgs(value: ResolveArgs): ResolveArgs {
  const parsed = resolveArgsSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error('invalid resolve');
  }

  return parsed.data;
}

const incidentStatusSchema = z.enum(incidentStatuses);

const seenBeforeSchema = z.strictObject({
  fix: z.string(),
  summary: z.string(),
});

const incidentSchema = z.strictObject({
  id: z.string(),
  seenBefore: seenBeforeSchema.nullable(),
  signature: z.string(),
  startedAt: z.int(),
  status: incidentStatusSchema,
  summary: z.string().nullable(),
});

const timelineEntrySchema = z.strictObject({
  at: z.int(),
  author: z.string(),
  id: z.string(),
  incidentId: z.string().nullable(),
  kind: z.enum(timelineKinds),
  text: z.string(),
});

const pastIncidentSchema = z.strictObject({
  fix: z.string().nullable().default(null),
  id: z.string(),
  postmortem: z.string().nullable().default(null),
  startedAt: z.int(),
  status: incidentStatusSchema,
  summary: z.string().nullable(),
});

const roomStateSchema = z.strictObject({
  awaitApproval: z.boolean().default(false),
  incident: incidentSchema.nullable(),
  leaderId: z.string().nullable(),
  participants: z.int().nonnegative(),
  pastIncidents: z.array(pastIncidentSchema),
  release: releaseSchema,
  releaseVersion: z.int().nonnegative(),
  timeline: z.array(timelineEntrySchema),
});

const breakItResultSchema = z.strictObject({
  release: releaseSchema,
  releaseVersion: z.int().nonnegative(),
});

const rollbackResultSchema = z.strictObject({
  applied: z.boolean(),
  state: roomStateSchema,
});

const resolveResultSchema = z.strictObject({
  status: incidentStatusSchema,
});

const askResultSchema = z.strictObject({
  answer: z.string().min(1),
  suggestRollback: z.boolean(),
});

function parseStored<T>(
  json: string,
  schema: z.ZodType<T>,
  message: string,
): T {
  const parsed = schema.safeParse(JSON.parse(json));
  if (!parsed.success) {
    throw new Error(message);
  }

  return parsed.data;
}

export function parseBreakItResult(json: string): BreakItResult {
  return parseStored(json, breakItResultSchema, 'invalid breakIt result');
}

export function parseRollbackResult(json: string): RollbackResult {
  return parseStored(json, rollbackResultSchema, 'invalid rollback result');
}

export function parseResolveResult(json: string): ResolveResult {
  return parseStored(json, resolveResultSchema, 'invalid resolve result');
}

export function parseAskResult(json: string): AskResult {
  return parseStored(json, askResultSchema, 'invalid ask result');
}
