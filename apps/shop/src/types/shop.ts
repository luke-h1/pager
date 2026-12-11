export interface ShopClock {
  random: () => number;
  sleep: (delayMs: number) => Promise<void>;
}

export interface ShopHandler {
  fetch(request: Request): Promise<Response>;
}
