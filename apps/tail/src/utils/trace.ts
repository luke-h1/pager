import type { ShopException } from '@pager/common';
import type {
  TraceItem,
  TraceItemFetchEventInfoRequest,
} from '@cloudflare/workers-types';

export function header(
  headers: Record<string, string>,
  name: string,
): string | null {
  const value = headers[name];

  if (value === undefined || value === '') {
    return null;
  }

  return value;
}

export function fetchRequest(
  event: TraceItem['event'],
): TraceItemFetchEventInfoRequest | null {
  if (event === null || !('request' in event)) {
    return null;
  }

  return event.request;
}

export function pathnameOf(url: string): string | null {
  try {
    return new URL(url).pathname;
  } catch {
    return null;
  }
}

export function statusOf(event: TraceItem['event']): number {
  if (
    event === null ||
    !('response' in event) ||
    event.response === undefined
  ) {
    return 0;
  }

  return event.response.status;
}

export function exceptionsOf(item: TraceItem): ShopException[] {
  return item.exceptions.map(exception => ({
    message: exception.message,
    name: exception.name,
  }));
}
