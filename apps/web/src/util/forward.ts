import { parseBrowserShopPath } from '@pager/common';

export function forwardToPager(pathname: string): boolean {
  return (
    pathname.startsWith('/agents/') || parseBrowserShopPath(pathname) !== null
  );
}

export function blocksOpenNextImage(pathname: string): boolean {
  return pathname.startsWith('/cdn-cgi/image/');
}
