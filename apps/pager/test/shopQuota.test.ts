import { describe, expect, test } from 'vitest';
import {
  consumeShopSlot,
  resetShopQuota,
  shopProxyMinuteLimit,
} from '../src/room/db.ts';
import type { RoomSql } from '../src/types/store.ts';

function memorySql(): RoomSql {
  const quota = new Map<string, number>();

  return {
    exec(query: string, ...bindings: (number | string | null)[]) {
      if (query.startsWith('CREATE')) {
        return { toArray: () => [] };
      }

      if (query.startsWith('SELECT count FROM quota')) {
        const key = `${String(bindings[0])}\0${String(bindings[1])}`;
        const count = quota.get(key);
        return {
          toArray: () => (count === undefined ? [] : [{ count }]),
        };
      }

      if (query.startsWith('INSERT INTO quota')) {
        const key = `${String(bindings[0])}\0${String(bindings[1])}`;
        quota.set(key, Number(bindings[2]));
        return { toArray: () => [] };
      }

      return { toArray: () => [] };
    },
  };
}

describe('shop proxy quota', () => {
  test('blocks after the minute limit, then allows again after reset', () => {
    const sql = memorySql();
    const now = Date.parse('2026-12-10T22:30:00.000Z');

    for (let i = 0; i < shopProxyMinuteLimit; i += 1) {
      expect(consumeShopSlot(sql, now)).toBe(true);
    }

    expect(consumeShopSlot(sql, now)).toBe(false);

    resetShopQuota(sql, now);
    expect(consumeShopSlot(sql, now)).toBe(true);
  });
});
