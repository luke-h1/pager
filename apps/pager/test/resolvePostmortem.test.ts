import { describe, expect, test } from 'vitest';
import { healthyRelease } from '@pager/common';
import type { RoomState } from '@pager/common';
import { applyMitigate, applyResolve } from '../src/room/commands.ts';
import { recoveryPostmortem } from '../src/room/postmortem.ts';

function baseState(): RoomState {
  return {
    awaitApproval: false,
    incident: {
      id: 'inc-1',
      seenBefore: null,
      signature: 'sig',
      startedAt: 1_000,
      status: 'open',
      summary: 'Checkout 5xx',
    },
    leaderId: null,
    participants: 1,
    pastIncidents: [],
    release: healthyRelease,
    releaseVersion: 2,
    timeline: [],
  };
}

describe('recovery postmortem', () => {
  test('mitigates on rollback, then resolves with a persisted postmortem', () => {
    const mitigated = applyMitigate(baseState(), 'inc-1', 2_000);
    expect(mitigated.incident?.status).toBe('mitigated');

    const postmortem = recoveryPostmortem('Checkout 5xx', healthyRelease);
    const resolved = applyResolve(mitigated, 'inc-1', 3_000, postmortem);
    const last = resolved.timeline[resolved.timeline.length - 1];

    expect(resolved.incident).toBeNull();

    expect(resolved.pastIncidents[0]).toEqual({
      fix: null,
      id: 'inc-1',
      postmortem,
      startedAt: 1_000,
      status: 'resolved',
      summary: 'Checkout 5xx',
    });

    expect(last?.text).toBe(postmortem);

    expect(last?.author).toBe('pager');
  });
});
