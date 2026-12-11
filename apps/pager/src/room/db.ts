import type { PastIncident, SeenBefore } from '@pager/common';
import type { IdempotencyRecord } from '../types/commands.ts';
import type { RoomSql } from '../types/store.ts';
import {
  countRowSchema,
  idempotencyRowSchema,
  quotaRowSchema,
  eventFloorRowSchema,
  incidentFixRowSchema,
  incidentHistoryRowSchema,
} from '../validation/sql.ts';

export const breakItPeriod = 'day';
export const shopProxyPeriod = 'minute';
// The demo sends one shop request a second. A cap of 60 turns the next
// call in that minute into a 429 on otherwise healthy traffic.
export const shopProxyMinuteLimit = 180;
export const idempotencyMaxRows = 256;
export const idempotencyTtlMs = 24 * 60 * 60 * 1000;
export const seenEventsMaxRows = 10_000;
export const seenEventsTtlMs = 24 * 60 * 60 * 1000;

const createIdempotency =
  'CREATE TABLE IF NOT EXISTS idempotency (key TEXT PRIMARY KEY, method TEXT NOT NULL, payload TEXT NOT NULL, result_json TEXT NOT NULL, created_at INTEGER NOT NULL)';

const createQuota =
  'CREATE TABLE IF NOT EXISTS quota (day TEXT NOT NULL, kind TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, kind))';

const createIncidents =
  'CREATE TABLE IF NOT EXISTS incidents (id TEXT PRIMARY KEY, signature TEXT NOT NULL, started_at INTEGER NOT NULL, resolved_at INTEGER, summary TEXT, fix TEXT, postmortem TEXT)';

const createSeen =
  'CREATE TABLE IF NOT EXISTS seen_events (event_id TEXT PRIMARY KEY, seen_at INTEGER NOT NULL)';

const createEventFloor =
  'CREATE TABLE IF NOT EXISTS event_floor (id INTEGER PRIMARY KEY CHECK (id = 1), at INTEGER NOT NULL)';

export function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function minuteKey(now: number): string {
  return new Date(now).toISOString().slice(0, 16);
}

function periodKey(period: 'day' | 'minute', now: number): string {
  if (period === 'minute') {
    return minuteKey(now);
  }

  return dayKey(now);
}

export function ensureRoomSchema(sql: RoomSql): void {
  sql.exec(createIdempotency);
  sql.exec(createQuota);
  sql.exec(createIncidents);
  sql.exec(createSeen);
  sql.exec(createEventFloor);
}

function countFrom(sql: RoomSql, query: string): number {
  const rows = sql.exec(query).toArray();
  const row = rows[0];
  if (row === undefined) {
    return 0;
  }

  const parsed = countRowSchema.safeParse(row);
  if (!parsed.success) {
    return 0;
  }

  return parsed.data.count;
}

function pruneIdempotency(sql: RoomSql, olderThan: number): void {
  sql.exec('DELETE FROM idempotency WHERE created_at < ?', olderThan);
}

function pruneSeenEvents(sql: RoomSql, olderThan: number): void {
  sql.exec('DELETE FROM seen_events WHERE seen_at < ?', olderThan);
}

function seenEventExists(sql: RoomSql, eventId: string): boolean {
  return (
    sql
      .exec('SELECT event_id FROM seen_events WHERE event_id = ?', eventId)
      .toArray().length > 0
  );
}

function evictOldestSeenEvents(sql: RoomSql, count: number): void {
  sql.exec(
    'DELETE FROM seen_events WHERE event_id IN (SELECT event_id FROM seen_events ORDER BY seen_at ASC, event_id ASC LIMIT ?)',
    count,
  );
}

export function readIdempotency<T>(
  sql: RoomSql,
  key: string,
  parse: (json: string) => T,
): IdempotencyRecord<T> | null {
  ensureRoomSchema(sql);
  const rows = sql
    .exec(
      'SELECT method, payload, result_json FROM idempotency WHERE key = ?',
      key,
    )
    .toArray();

  const row = rows[0];
  if (row === undefined) {
    return null;
  }

  const parsed = idempotencyRowSchema.safeParse(row);

  if (!parsed.success) {
    return null;
  }

  return {
    method: parsed.data.method,
    payload: parsed.data.payload,
    result: parse(parsed.data.result_json),
  };
}

export function writeIdempotency(
  sql: RoomSql,
  key: string,
  method: string,
  payload: string,
  resultJson: string,
  createdAt: number,
): void {
  ensureRoomSchema(sql);
  pruneIdempotency(sql, createdAt - idempotencyTtlMs);

  if (
    countFrom(sql, 'SELECT COUNT(*) AS count FROM idempotency') >=
    idempotencyMaxRows
  ) {
    throw new Error('idempotency store full');
  }

  sql.exec(
    'INSERT INTO idempotency (key, method, payload, result_json, created_at) VALUES (?, ?, ?, ?, ?)',
    key,
    method,
    payload,
    resultJson,
    createdAt,
  );
}

export function claimSeenEvent(
  sql: RoomSql,
  eventId: string,
  seenAt: number,
): boolean {
  ensureRoomSchema(sql);
  pruneSeenEvents(sql, seenAt - seenEventsTtlMs);
  if (seenEventExists(sql, eventId)) {
    return false;
  }

  // Rejecting a new id here stops metrics. Evict the oldest instead.
  const count = countFrom(sql, 'SELECT COUNT(*) AS count FROM seen_events');
  if (count >= seenEventsMaxRows) {
    evictOldestSeenEvents(sql, count - seenEventsMaxRows + 1);
  }

  const inserted = sql
    .exec(
      'INSERT INTO seen_events (event_id, seen_at) VALUES (?, ?) ON CONFLICT (event_id) DO NOTHING RETURNING event_id',
      eventId,
      seenAt,
    )
    .toArray();
  return inserted.length === 1;
}

export function readQuota(
  sql: RoomSql,
  kind: string,
  now: number,
  period: 'day' | 'minute' = breakItPeriod,
): number {
  ensureRoomSchema(sql);
  const rows = sql
    .exec(
      'SELECT count FROM quota WHERE day = ? AND kind = ?',
      periodKey(period, now),
      kind,
    )
    .toArray();
  const row = rows[0];
  if (row === undefined) {
    return 0;
  }

  const parsed = quotaRowSchema.safeParse(row);
  if (!parsed.success) {
    return 0;
  }

  return parsed.data.count;
}

export function writeQuota(
  sql: RoomSql,
  kind: string,
  now: number,
  count: number,
  period: 'day' | 'minute' = breakItPeriod,
): void {
  ensureRoomSchema(sql);
  sql.exec(
    'INSERT INTO quota (day, kind, count) VALUES (?, ?, ?) ON CONFLICT(day, kind) DO UPDATE SET count = excluded.count',
    periodKey(period, now),
    kind,
    count,
  );
}

export function consumeShopSlot(sql: RoomSql, now: number): boolean {
  const used = readQuota(sql, 'shop', now, shopProxyPeriod);
  if (used >= shopProxyMinuteLimit) {
    return false;
  }

  writeQuota(sql, 'shop', now, used + 1, shopProxyPeriod);
  return true;
}

export function resetShopQuota(sql: RoomSql, now: number): void {
  writeQuota(sql, 'shop', now, 0, shopProxyPeriod);
}

export function insertIncident(
  sql: RoomSql,
  id: string,
  signature: string,
  startedAt: number,
  summary: string,
): void {
  ensureRoomSchema(sql);
  sql.exec(
    'INSERT INTO incidents (id, signature, started_at, resolved_at, summary, fix, postmortem) VALUES (?, ?, ?, NULL, ?, NULL, NULL) ON CONFLICT(id) DO NOTHING',
    id,
    signature,
    startedAt,
    summary,
  );
}

export function writeIncidentFix(sql: RoomSql, id: string, fix: string): void {
  ensureRoomSchema(sql);
  sql.exec('UPDATE incidents SET fix = ? WHERE id = ?', fix, id);
}

export function readPastIncidents(sql: RoomSql): PastIncident[] {
  ensureRoomSchema(sql);
  const rows = sql
    .exec(
      'SELECT id, started_at, resolved_at, summary, fix, postmortem FROM incidents ORDER BY started_at ASC',
    )
    .toArray();
  const incidents: PastIncident[] = [];
  for (const row of rows) {
    const parsed = incidentHistoryRowSchema.safeParse(row);
    if (!parsed.success) {
      continue;
    }

    incidents.push({
      fix: parsed.data.fix ?? null,
      id: parsed.data.id,
      postmortem: parsed.data.postmortem ?? null,
      startedAt: parsed.data.started_at,
      status: parsed.data.resolved_at == null ? 'open' : 'resolved',
      summary: parsed.data.summary ?? null,
    });
  }

  return incidents;
}

export function readEventFloor(sql: RoomSql): number {
  ensureRoomSchema(sql);
  const rows = sql.exec('SELECT at FROM event_floor WHERE id = 1').toArray();
  const row = rows[0];
  if (row === undefined) {
    return 0;
  }

  const parsed = eventFloorRowSchema.safeParse(row);
  if (!parsed.success) {
    return 0;
  }

  return parsed.data.at;
}

export function writeEventFloor(sql: RoomSql, at: number): void {
  ensureRoomSchema(sql);
  sql.exec(
    'INSERT INTO event_floor (id, at) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET at = excluded.at',
    at,
  );
}

export function closeIncidentWithPostmortem(
  sql: RoomSql,
  id: string,
  postmortem: string,
  resolvedAt: number,
): void {
  ensureRoomSchema(sql);
  sql.exec(
    'UPDATE incidents SET postmortem = ?, resolved_at = ? WHERE id = ?',
    postmortem,
    resolvedAt,
    id,
  );
}

export function readSeenBefore(
  sql: RoomSql,
  signature: string,
): SeenBefore | null {
  ensureRoomSchema(sql);
  const rows = sql
    .exec(
      'SELECT fix, summary FROM incidents WHERE signature = ? AND fix IS NOT NULL ORDER BY started_at DESC LIMIT 1',
      signature,
    )
    .toArray();
  const row = rows[0];
  if (row === undefined) {
    return null;
  }

  const parsed = incidentFixRowSchema.safeParse(row);
  if (!parsed.success || parsed.data.fix === null) {
    return null;
  }

  return { fix: parsed.data.fix, summary: parsed.data.summary ?? '' };
}
