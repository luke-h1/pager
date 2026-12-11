import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { claimSeenEvent, seenEventsMaxRows } from '../src/room/db.ts';
import type { RoomCursor, RoomSql } from '../src/types/store.ts';

class SeenSql implements RoomSql {
  private readonly rows = new Map<string, number>();

  exec(query: string, ...bindings: (number | string | null)[]): RoomCursor {
    const sql = query.replaceAll(/\s+/g, ' ').trim();
    if (sql.startsWith('CREATE TABLE')) {
      return cursor([]);
    }

    if (sql.startsWith('DELETE FROM seen_events WHERE seen_at <')) {
      const olderThan = numberBinding(bindings[0]);
      for (const [eventId, seenAt] of this.rows) {
        if (seenAt < olderThan) {
          this.rows.delete(eventId);
        }
      }

      return cursor([]);
    }

    if (sql.startsWith('SELECT event_id FROM seen_events WHERE event_id =')) {
      const eventId = stringBinding(bindings[0]);
      const seenAt = this.rows.get(eventId);
      return cursor(seenAt === undefined ? [] : [{ event_id: eventId }]);
    }

    if (sql.startsWith('SELECT COUNT(*) AS count FROM seen_events')) {
      return cursor([{ count: this.rows.size }]);
    }

    if (sql.startsWith('DELETE FROM seen_events WHERE event_id IN')) {
      const limit = numberBinding(bindings[0]);
      const oldest = [...this.rows.entries()]
        .sort((left, right) => {
          if (left[1] !== right[1]) {
            return left[1] - right[1];
          }

          return left[0].localeCompare(right[0]);
        })
        .slice(0, limit);
      for (const [eventId] of oldest) {
        this.rows.delete(eventId);
      }

      return cursor([]);
    }

    if (sql.startsWith('INSERT INTO seen_events')) {
      const eventId = stringBinding(bindings[0]);
      const seenAt = numberBinding(bindings[1]);
      if (this.rows.has(eventId)) {
        return cursor([]);
      }

      this.rows.set(eventId, seenAt);
      return cursor([{ event_id: eventId }]);
    }

    throw new Error(`unexpected sql: ${sql}`);
  }
}

function cursor(rows: readonly object[]): RoomCursor {
  return {
    toArray: () => rows,
  };
}

function numberBinding(value: number | string | null | undefined): number {
  return z.number().parse(value);
}

function stringBinding(value: number | string | null | undefined): string {
  return z.string().parse(value);
}

describe('seen shop events', () => {
  test('keeps accepting a new event after the dedupe table is full', () => {
    const sql = new SeenSql();
    const start = 1_700_000_000_000;
    for (let index = 0; index < seenEventsMaxRows; index += 1) {
      claimSeenEvent(sql, `old-${index}`, start + index);
    }

    expect(claimSeenEvent(sql, 'fresh', start + seenEventsMaxRows)).toBe(true);

    expect(claimSeenEvent(sql, 'fresh', start + seenEventsMaxRows + 1)).toBe(
      false,
    );

    expect(claimSeenEvent(sql, 'old-0', start + seenEventsMaxRows + 2)).toBe(
      true,
    );
  });
});
