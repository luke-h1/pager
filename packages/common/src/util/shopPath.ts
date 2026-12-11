import { shopRoutes, type ShopRoute, type ShopPath } from '../types/shopEvent';

const routePattern = shopRoutes.map(route => route.slice(1)).join('|');
const shopPath = new RegExp(`^/room/([^/]+)/(${routePattern})$`);
const browserShopPath = new RegExp(`^/room/([^/]+)/shop/(${routePattern})$`);

function namedRoute(name: string): ShopRoute | null {
  return shopRoutes.find(route => route === `/${name}`) ?? null;
}

function matchPath(pattern: RegExp, pathname: string): ShopPath | null {
  const match = pattern.exec(pathname);
  const roomId = match?.[1];
  const routeName = match?.[2];

  if (roomId === undefined || routeName === undefined) {
    return null;
  }

  const route = namedRoute(routeName);

  if (route === null) {
    return null;
  }

  return { roomId, route };
}

export function parseShopPath(pathname: string): ShopPath | null {
  return matchPath(shopPath, pathname);
}

export function parseBrowserShopPath(pathname: string): ShopPath | null {
  return matchPath(browserShopPath, pathname);
}

export function internalShopPath(path: ShopPath): string {
  return `/room/${path.roomId}${path.route}`;
}

export function readShopRoute(pathname: string): ShopRoute | null {
  const parsed = parseShopPath(pathname);
  if (parsed !== null) {
    return parsed.route;
  }

  return shopRoutes.find(route => route === pathname) ?? null;
}
