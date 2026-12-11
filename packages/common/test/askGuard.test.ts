import { describe, expect, test } from 'vitest';
import { askClientError } from '../src/util/askError.ts';
import { askTextMaxLength } from '../src/validation/rpc.ts';
import { causeFromDetection } from '../src/util/incidentCopy.ts';
import { parseAskArgs } from '../src/validation/rpc.ts';
import { readShopEvent } from '../src/validation/shopEvent.ts';
import type { ShopEvent } from '../src/types/shopEvent.ts';

describe('ask text limit', () => {
  test('ask text over the limit is rejected', () => {
    expect(() =>
      parseAskArgs({
        idempotencyKey: '5f0b0e3a-1c2d-4e5f-8a9b-0c1d2e3f4a5b',
        text: 'a'.repeat(askTextMaxLength + 1),
      }),
    ).toThrow('invalid ask');
  });

  test('a too-long ask names the limit', () => {
    expect(askClientError('invalid ask')).toBe(
      `Ask is limited to ${askTextMaxLength} characters.`,
    );
  });

  test('a spectator ask says they can watch', () => {
    expect(askClientError('spectators can watch, not change the room')).toBe(
      'Spectators can watch, not change the room.',
    );
  });

  test('other ask failures stay a connection error', () => {
    expect(askClientError('network down')).toBe(
      'Ask failed. Check the Room connection and try again.',
    );
  });
});

function shopEvent(overrides: Partial<ShopEvent> = {}): ShopEvent {
  return {
    eventId: 'evt-1',
    eventTimestamp: 1,
    exceptions: [
      {
        message: 'checkout rejected the payment',
        name: 'CheckoutFailed',
      },
    ],
    firstLogLine: null,
    outcome: 'exception',
    roomId: 'demo',
    route: '/checkout',
    status: 500,
    wallTimeMs: 12,
    ...overrides,
  };
}

describe('shop event text', () => {
  test('long exception text is clipped before it is stored', () => {
    const event = readShopEvent(
      shopEvent({
        exceptions: [{ message: 'm'.repeat(400), name: 'n'.repeat(80) }],
        firstLogLine: 'l'.repeat(400),
      }),
    );

    expect(event?.exceptions[0]?.message).toHaveLength(160);

    expect(event?.exceptions[0]?.name).toHaveLength(64);

    expect(event?.firstLogLine).toHaveLength(160);
  });
});

describe('incident cause', () => {
  test('a long shop error does not become a long incident', () => {
    const cause = causeFromDetection({
      errorMessage: 'm'.repeat(400),
      errorName: 'CheckoutFailed',
      route: '/checkout',
      status: 500,
    });

    expect(cause.length).toBeLessThanOrEqual(180);

    expect(cause).toContain('CheckoutFailed');

    expect(cause).toContain('/checkout');
  });
});
