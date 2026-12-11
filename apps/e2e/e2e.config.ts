import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';

export default {
  tests: 'tests/**/*.e2e.ts',
  targets: [
    {
      engine: web({
        viewport: { width: 1280, height: 800 },
      }),
      app: {
        url: 'http://127.0.0.1:3100',
        readyUrl: 'http://127.0.0.1:3100/room/demo',
        environment: 'test',
        command: {
          executable: 'bun',
          args: ['run', 'dev'],
          cwd: '../..',
          reuseExisting: true,
          startupTimeout: 300_000,
          log: '.e2e/logs/app.log',
        },
      },
    },
  ],
} satisfies E2EConfig;
