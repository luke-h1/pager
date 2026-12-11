interface OpenNextWorkerEnv {
  PAGER: { fetch(request: Request): Promise<Response> };
}

interface OpenNextExecutionContext {
  waitUntil(promise: Promise<void>): void;
}

interface OpenNextHandler {
  fetch(
    request: Request,
    env: OpenNextWorkerEnv,
    ctx: OpenNextExecutionContext,
  ): Response | Promise<Response>;
}

declare const handler: OpenNextHandler;

export default handler;
