import type { BreakItResult, RoomState, TimelineEntry } from '@pager/common';

export interface IdempotencyRecord<T> {
  method: string;
  payload: string;
  result: T;
}

export interface BreakOutcome {
  result: BreakItResult;
  state: RoomState;
}

export type RollbackOutcome =
  | {
      applied: false;
      state: RoomState;
      written: null;
    }
  | {
      applied: true;
      state: RoomState;
      written: TimelineEntry;
    };
