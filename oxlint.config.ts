import { defineConfig } from 'oxlint';
import {
  antiSlopRules,
  antiSlopRulesOff,
  stylePlugin,
} from './packages/config/oxlint.shared.ts';

export default defineConfig({
  ignorePatterns: [
    'tools/oxlint/anti-slop/**',
    'tools/oxlint/style/**',
    'oxlint.config.ts',
    '**/oxlint.config.ts',
    'packages/config/oxlint.*.ts',
    '**/dist/**',
    '**/.next/**',
    '**/.open-next/**',
    '**/.wrangler/**',
    '**/scripts/**',
    '**/__mocks__/**',
    '**/mocks/**',
  ],
  jsPlugins: [
    {
      name: 'anti-slop',
      specifier: './tools/oxlint/anti-slop/index.ts',
    },
    stylePlugin,
  ],
  options: {
    typeAware: true,
  },
  categories: {
    correctness: 'off',
  },
  rules: {
    'style/blank-line-after-block': 'error',
    'max-lines-per-function': 'off',
    ...antiSlopRules,
  },
  overrides: [
    {
      files: ['**/__tests__/**', '**/test/**'],
      rules: antiSlopRulesOff,
    },
  ],
});
