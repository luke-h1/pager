import type { ShopEvent } from '@pager/common';
import type { RoomSql } from '../types/store.ts';
import { claimSeenEvent } from './db.ts';

export function acceptNewEvents(
  sql: RoomSql,
  events: readonly ShopEvent[],
  seenAt: number,
): ShopEvent[] {
  const fresh: ShopEvent[] = [];
  for (const event of events) {
    if (claimSeenEvent(sql, event.eventId, seenAt)) {
      fresh.push(event);
    }
  }

  return fresh;
}

export function eventsAfter(
  events: readonly ShopEvent[],
  floor: number,
): ShopEvent[] {
  if (floor === 0) {
    return [...events];
  }

  return events.filter(event => event.eventTimestamp > floor);
}
