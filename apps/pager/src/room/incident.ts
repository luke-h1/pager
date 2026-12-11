import { hashText } from '@pager/common';

export function incidentSignature(
  route: string,
  status: number,
  errorName: string,
): string {
  const statusClass = status === 429 ? '429' : `${Math.floor(status / 100)}xx`;
  return hashText(`${route}|${statusClass}|${errorName}`);
}

export function incidentId(
  roomId: string,
  signature: string,
  startedAt: number,
): string {
  const minute = Math.floor(startedAt / 60_000);
  return hashText(`${roomId}|${signature}|${minute}`);
}
