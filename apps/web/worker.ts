import handler from './open-next-handler.js';
import { blocksOpenNextImage, forwardToPager } from './src/util/forward.ts';

interface WorkerEnv {
  PAGER: { fetch(request: Request): Promise<Response> };
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<void>): void;
}

const worker = {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: WorkerExecutionContext,
  ): Promise<Response> {
    const pathname = new URL(request.url).pathname;
    if (blocksOpenNextImage(pathname)) {
      return new Response(null, { status: 404 });
    }

    if (forwardToPager(pathname)) {
      return env.PAGER.fetch(request);
    }

    return handler.fetch(request, env, ctx);
  },
};

export default worker;
