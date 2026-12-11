import { shopHandler } from './handlers/shopHandler';
import type { ShopClock } from './types/shop';

export const liveClock: ShopClock = {
  random: () => Math.random(),
  sleep: delayMs =>
    new Promise(resolve => {
      setTimeout(resolve, delayMs);
    }),
};

const worker: ExportedHandler<Env> = shopHandler(liveClock);

export default worker;
