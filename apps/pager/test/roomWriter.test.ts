import { describe, expect, test } from 'vitest';
import { assertRoomWriter } from '../src/room/presence.ts';

describe('room writer', () => {
  test('a spectator cannot change the room', () => {
    expect(() => {
      assertRoomWriter(true);
    }).toThrow('spectators can watch, not change the room');
  });

  test('a writer can change the room', () => {
    expect(() => {
      assertRoomWriter(false);
    }).not.toThrow();
  });
});
