import type { JoinedConnection } from '../types/presence';

/**
 * Maximum open writer connections before new joins become spectators.
 */
export const writerCap = 25;

export function isSpectator(existingConnections: number): boolean {
  return existingConnections >= writerCap;
}

export function isJoiningSpectator(openSockets: number): boolean {
  return isSpectator(openSockets - 1);
}

export function assertRoomWriter(readonly: boolean): void {
  if (readonly) {
    throw new Error('spectators can watch, not change the room');
  }
}

/**
 * Runs `work` with Durable Object storage writable, then restores prev flag.
 */
export function runAsWriter<TResult>(
  readonly: boolean,
  setReadonly: (value: boolean) => void,
  work: () => TResult,
): TResult {
  if (!readonly) {
    return work();
  }

  setReadonly(false);
  try {
    return work();
  } finally {
    setReadonly(true);
  }
}

const joinedPrefix = 'joined:';

export function joinedTag(at: number): string {
  return `${joinedPrefix}${at}`;
}

export function joinedAtFromTags(tags: readonly string[]): number {
  const tag = tags.find(item => item.startsWith(joinedPrefix));
  if (tag === undefined) {
    return 0;
  }

  const value = Number(tag.slice(joinedPrefix.length));
  return Number.isFinite(value) ? value : 0;
}

/**
 * Keeps `current` when that connection is still open. Otherwise picks the oldest join, then the lowest id.
 */
export function nextLeader(
  current: string | null,
  connections: readonly JoinedConnection[],
): string | null {
  if (connections.some(connection => connection.id === current)) {
    return current;
  }

  const oldest = [...connections].sort((left, right) => {
    if (left.joinedAt !== right.joinedAt) {
      return left.joinedAt - right.joinedAt;
    }

    return left.id < right.id ? -1 : 1;
  })[0];

  return oldest?.id ?? null;
}
