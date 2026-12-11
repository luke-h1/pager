import { healthyRelease, releaseForFault } from '@pager/common';
import type {
  Fault,
  PastIncident,
  RoomState,
  TimelineEntry,
} from '@pager/common';
import type {
  BreakOutcome,
  IdempotencyRecord,
  RollbackOutcome,
} from '../types/commands.ts';

const timelineLimit = 50;

export function appendTimeline(
  timeline: readonly TimelineEntry[],
  entry: TimelineEntry,
): TimelineEntry[] {
  return [...timeline, entry].slice(-timelineLimit);
}

function withEntry(state: RoomState, entry: TimelineEntry): RoomState {
  return {
    ...state,
    timeline: appendTimeline(state.timeline, entry),
  };
}

export function applyBreak(
  state: RoomState,
  kind: Fault,
  now: number,
): BreakOutcome {
  const release = releaseForFault(kind);
  const next = withEntry(
    {
      ...state,
      release,
      releaseVersion: state.releaseVersion + 1,
    },
    {
      at: now,
      author: 'operator',
      id: `${now}:break`,
      incidentId: state.incident?.id ?? null,
      kind: 'system',
      text: `Release set to ${release}`,
    },
  );

  return {
    result: { release, releaseVersion: next.releaseVersion },
    state: next,
  };
}

export function applyMitigate(
  state: RoomState,
  id: string,
  now: number,
): RoomState {
  const incident = state.incident;
  if (incident === null || incident.id !== id) {
    return state;
  }

  if (incident.status === 'mitigated') {
    return state;
  }

  return withEntry(
    {
      ...state,
      incident: {
        ...incident,
        status: 'mitigated',
      },
    },
    {
      at: now,
      author: 'pager',
      id: `${incident.id}:mitigate`,
      incidentId: incident.id,
      kind: 'system',
      text: 'Rollback applied. Watching traffic recover.',
    },
  );
}

export function applyResolve(
  state: RoomState,
  id: string,
  now: number,
  postmortem: string | null = null,
): RoomState {
  const incident = state.incident;
  if (incident === null || incident.id !== id) {
    return state;
  }

  const text = postmortem ?? 'Incident resolved. Verified traffic is healthy.';
  const past: PastIncident = {
    fix: null,
    id: incident.id,
    postmortem,
    startedAt: incident.startedAt,
    status: 'resolved',
    summary: incident.summary,
  };

  return withEntry(
    {
      ...state,
      incident: null,
      pastIncidents: [past, ...state.pastIncidents].slice(0, 10),
    },
    {
      at: now,
      author: 'pager',
      id: `${incident.id}:resolve`,
      incidentId: incident.id,
      kind: 'pager',
      text,
    },
  );
}

export function applyRollback(
  state: RoomState,
  expectedReleaseVersion: number,
  now: number,
): RollbackOutcome {
  if (
    state.release === healthyRelease ||
    state.releaseVersion !== expectedReleaseVersion
  ) {
    return { applied: false, state, written: null };
  }

  const entry: TimelineEntry = {
    at: now,
    author: 'operator',
    id: `${now}:rollback`,
    incidentId: state.incident?.id ?? null,
    kind: 'system',
    text: `Rolled back to ${healthyRelease}`,
  };

  return {
    applied: true,
    state: withEntry(
      {
        ...state,
        release: healthyRelease,
        releaseVersion: state.releaseVersion + 1,
      },
      entry,
    ),
    written: entry,
  };
}

export function runIdempotent<T>(
  stored: IdempotencyRecord<T> | null,
  write: (record: IdempotencyRecord<T>) => void,
  method: string,
  payload: string,
  work: () => T,
): T {
  if (stored !== null) {
    if (stored.method !== method || stored.payload !== payload) {
      throw new Error('idempotency key reused');
    }

    return stored.result;
  }

  const result = work();
  write({ method, payload, result });
  return result;
}
