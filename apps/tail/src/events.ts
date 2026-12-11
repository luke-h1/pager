import {
  parseShopPath,
  pagerEventIdHeader,
  readShopEvent,
} from '@pager/common';
import type { ShopEvent } from '@pager/common';
import {
  fetchRequest,
  pathnameOf,
  header,
  exceptionsOf,
  statusOf,
} from './utils/trace';
import { firstLogLine } from './validation/logLine';

export function shopEventFromTrace(item: TraceItem): ShopEvent | null {
  const request = fetchRequest(item.event);
  if (request === null) {
    return null;
  }

  const pathname = pathnameOf(request.url);
  if (pathname === null) {
    return null;
  }

  const path = parseShopPath(pathname);
  if (path === null) {
    return null;
  }

  const eventTimestamp = item.eventTimestamp ?? 0;
  const eventId = header(request.getUnredacted().headers, pagerEventIdHeader);
  if (eventId === null) {
    return null;
  }

  return readShopEvent({
    eventId,
    eventTimestamp,
    exceptions: exceptionsOf(item),
    firstLogLine: firstLogLine(item.logs),
    outcome: item.outcome,
    roomId: path.roomId,
    route: path.route,
    status: statusOf(item.event),
    wallTimeMs: item.wallTime,
  });
}

export function shopEventsFromTraces(items: readonly TraceItem[]): ShopEvent[] {
  const events: ShopEvent[] = [];
  for (const item of items) {
    const event = shopEventFromTrace(item);
    if (event !== null) {
      events.push(event);
    }
  }

  return events;
}
