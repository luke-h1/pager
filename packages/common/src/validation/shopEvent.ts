import { z } from 'zod';
import { shopRoutes, type ShopEvent } from '../types/shopEvent.ts';
import { clipText } from '../util/clipText.ts';

const exceptionNameMax = 64;
const exceptionMessageMax = 160;

export const shopRouteSchema = z.enum(shopRoutes);

const shopExceptionSchema = z.strictObject({
  message: z.string().max(exceptionMessageMax),
  name: z.string().min(1).max(exceptionNameMax),
});

export const shopEventSchema = z.strictObject({
  eventId: z.string().min(1).max(256),
  eventTimestamp: z.number().nonnegative(),
  exceptions: z.array(shopExceptionSchema).max(32),
  firstLogLine: z.string().max(exceptionMessageMax).nullable(),
  outcome: z.string().min(1),
  roomId: z.string().min(1).max(128),
  route: shopRouteSchema,
  status: z.int().min(0).max(599),
  wallTimeMs: z.number().nonnegative(),
});

export function readShopEvent(value: ShopEvent): ShopEvent | null {
  const clipped: ShopEvent = {
    ...value,
    exceptions: value.exceptions.slice(0, 32).map(exception => ({
      message: clipText(exception.message, exceptionMessageMax),
      name: clipText(exception.name, exceptionNameMax),
    })),
    firstLogLine:
      value.firstLogLine === null
        ? null
        : clipText(value.firstLogLine, exceptionMessageMax),
  };
  const parsed = shopEventSchema.safeParse(clipped);
  if (!parsed.success) {
    return null;
  }

  return parsed.data;
}
