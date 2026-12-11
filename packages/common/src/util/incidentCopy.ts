import { healthyRelease } from '../types/release.ts';
import type { Incident } from '../types/room.ts';
import { clipText } from './clipText.ts';

const causeNameMax = 64;
const causeMessageMax = 151;

export interface IncidentCause {
  errorMessage: string;
  errorName: string;
  route: string;
  status: number;
}

export function causeFromDetection(found: IncidentCause): string {
  if (found.status === 200) {
    return `Responses on ${found.route} slower than 2s`;
  }

  if (found.errorName !== '' && found.errorMessage !== '') {
    const name = clipText(found.errorName, causeNameMax);
    const message = clipText(found.errorMessage, causeMessageMax);
    return `${name}: ${message} on ${found.route}`;
  }

  if (found.errorName !== '') {
    return `${clipText(found.errorName, causeNameMax)} on ${found.route}`;
  }

  return `HTTP ${found.status} on ${found.route}`;
}

export function rollbackThought(incident: Incident | null): string {
  const cause = incident?.summary?.trim() || 'elevated shop errors';
  const seen = incident?.seenBefore;

  if (seen !== null && seen !== undefined && seen.fix.trim() !== '') {
    return `Incident looks resolved. The cause was ${cause}. This matches a previous incident, and last time the fix was ${seen.fix}. Rolled back to ${healthyRelease} so the error window can clear.`;
  }

  return `Incident looks resolved. The cause was ${cause}. Rolled back to ${healthyRelease} because that release was producing the errors, and the healthy release lets new traffic prove the fault is gone.`;
}
