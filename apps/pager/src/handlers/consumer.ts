import { readShopEvent } from '@pager/common';
import type {
  DeliveredEvent,
  RoomLookup,
  ShopEventPartition,
} from '../types/consumer';

export function partitionShopEvents(
  messages: readonly DeliveredEvent[],
): ShopEventPartition {
  const accepted: DeliveredEvent[] = [];
  const rejected: DeliveredEvent[] = [];
  for (const message of messages) {
    if (readShopEvent(message.body) === null) {
      rejected.push(message);
      continue;
    }

    accepted.push(message);
  }

  return { accepted, rejected };
}

export async function deliverQueue(
  messages: readonly DeliveredEvent[],
  rooms: RoomLookup,
): Promise<void> {
  const { accepted, rejected } = partitionShopEvents(messages);
  for (const message of rejected) {
    message.ack();
  }

  await deliverBatch(accepted, rooms);
}

export async function deliverBatch(
  messages: readonly DeliveredEvent[],
  rooms: RoomLookup,
): Promise<void> {
  const groups = new Map<string, DeliveredEvent[]>();
  for (const message of messages) {
    const group = groups.get(message.body.roomId) ?? [];
    group.push(message);
    groups.set(message.body.roomId, group);
  }

  for (const [roomId, group] of groups) {
    try {
      const events = group.flatMap(message => {
        const event = readShopEvent(message.body);
        return event === null ? [] : [event];
      });
      await rooms.room(roomId).ingest(events);
      for (const message of group) {
        message.ack();
      }
    } catch {
      for (const message of group) {
        message.retry();
      }
    }
  }
}
