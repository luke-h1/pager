import type { ShopEvent } from '@pager/common';

export interface RoomIngest {
  ingest(events: ShopEvent[]): Promise<void>;
}

export interface RoomLookup {
  room(roomId: string): RoomIngest;
}

export interface DeliveredEvent {
  ack(): void;
  body: ShopEvent;
  retry(): void;
}

export interface ShopEventPartition {
  accepted: DeliveredEvent[];
  rejected: DeliveredEvent[];
}
