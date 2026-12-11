import { describe, expect, test } from 'vitest';
import type { ShopEvent } from '@pager/common';
import { deliverBatch } from '../src/handlers/consumer.ts';

function shopEvent(message: string): ShopEvent {
  return {
    eventId: 'evt-1',
    eventTimestamp: 1,
    exceptions: [{ message, name: 'CheckoutFailed' }],
    firstLogLine: null,
    outcome: 'exception',
    roomId: 'demo',
    route: '/checkout',
    status: 500,
    wallTimeMs: 12,
  };
}

describe('shop event delivery', () => {
  test('ingest receives clipped exception text', async () => {
    const ingested: ShopEvent[][] = [];
    await deliverBatch(
      [
        {
          ack: () => undefined,
          body: shopEvent('m'.repeat(400)),
          retry: () => undefined,
        },
      ],
      {
        room: () => ({
          ingest: async events => {
            ingested.push(events);
          },
        }),
      },
    );

    expect(ingested[0]?.[0]?.exceptions[0]?.message).toHaveLength(160);
  });
});
