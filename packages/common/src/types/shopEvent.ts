export const shopRoutes = ['/products', '/cart', '/checkout'] as const;

export type ShopRoute = (typeof shopRoutes)[number];

export interface ShopException {
  message: string;
  name: string;
}

export interface ShopEvent {
  eventId: string;
  eventTimestamp: number;
  exceptions: ShopException[];
  firstLogLine: string | null;
  outcome: string;
  roomId: string;
  route: ShopRoute;
  status: number;
  wallTimeMs: number;
}

export interface ShopPath {
  roomId: string;
  route: ShopRoute;
}
