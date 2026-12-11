import type { Release } from '@pager/common';

export function recoveryPostmortem(
  summary: string | null,
  release: Release,
): string {
  const trimmed = summary?.trim();
  const what =
    trimmed === undefined || trimmed === '' ? 'Elevated shop errors' : trimmed;
  return `${what}. Rolled back to ${release}. Verified traffic is healthy again. Create a postmortem covering the fault, the rollback, and follow-ups.`;
}
