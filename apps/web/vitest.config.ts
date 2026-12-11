import { transformSync } from '@babel/core';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;

export default defineConfig({
  resolve: {
    alias: {
      '@src': path.join(root, 'src'),
    },
  },
  plugins: [
    {
      name: 'stylex-test',
      enforce: 'pre',
      transform(code, id) {
        if (!id.includes('/apps/web/app/') || !id.endsWith('.tsx')) {
          return null;
        }

        const result = transformSync(code, {
          babelrc: false,
          configFile: false,
          filename: id,
          parserOpts: { plugins: ['jsx', 'typescript'] },
          plugins: [
            [
              '@stylexjs/babel-plugin',
              {
                dev: true,
                runtimeInjection: false,
                unstable_moduleResolution: { type: 'commonJS' },
              },
            ],
          ],
        });
        if (result?.code === undefined || result.code === null) {
          return null;
        }

        return { code: result.code };
      },
    },
  ],
  test: {
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    passWithNoTests: true,
  },
});
